"""Construit reperes-force.json depuis un clone d'OpenPowerlifting (domaine public).

  git clone --depth 1 --filter=blob:none --sparse https://gitlab.com/openpowerlifting/opl-data.git
  cd opl-data && git sparse-checkout set $(printf 'meet-data/%s ' FEDS...)   # liste FEDS ci-dessous
  python3 -I build-strength-reference.py chemin/opl-data reperes-force.json
"""
import csv, glob, json, os, re, subprocess, sys
import numpy as np

FEDS = ('usapl ffforce pa cpu bp epa bvdk fipl aep ipf epf napf apu nzpf afpf knkf-sp ssf nsf dsf '
        'svnl pzkfits jpa oceaniapf nordicpf').split()
PERCENTILES = [5, 10, 25, 50, 75, 90, 95]
GRIDS = {'M': list(range(55, 141, 5)), 'F': list(range(45, 111, 5))}
LIFTS = (('total', 'TotalKg'), ('squat', 'Best3SquatKg'), ('bench', 'Best3BenchKg'), ('deadlift', 'Best3DeadliftKg'))


def num(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def load(root):
    best, seen = {}, set()
    for fed in FEDS:
        for path in glob.glob(f'{root}/meet-data/{fed}/**/entries.csv', recursive=True):
            with open(os.path.join(os.path.dirname(path), 'meet.csv'), encoding='utf8') as handle:
                year = int(next(csv.DictReader(handle))['Date'][:4])
            if year < 2015:
                continue
            with open(path, encoding='utf8') as handle:
                for row in csv.DictReader(handle):
                    if row.get('Equipment') != 'Raw' or row.get('Sex') not in GRIDS:
                        continue
                    if row.get('Place') in ('DQ', 'DD', 'NS', 'G'):
                        continue
                    weight = num(row.get('BodyweightKg'))
                    age = num((row.get('Age') or '').replace('~', ''))
                    born = num(row.get('BirthYear')) or num((row.get('BirthDate') or '')[:4])
                    if not age:
                        age = year - born if born else None
                    if not weight or age is None or not 18 <= age < 40:
                        continue
                    event = row.get('Event') or ''
                    seen.add(fed)
                    for lift, column in LIFTS:
                        if not (event == 'SBD' or (lift == 'bench' and 'B' in event)):
                            continue
                        kg = num(row.get(column))
                        if not kg or kg <= 0:
                            continue
                        score = kg / weight ** (2 / 3)
                        key = (lift, row['Sex'], row['Name'])
                        if key not in best or score > best[key][0]:
                            best[key] = (score, weight, kg)
    return best, seen


def main(root, target):
    best, seen = load(root)
    references = {}
    for sex, grid in GRIDS.items():
        for lift in ('squat', 'bench', 'deadlift', 'total'):
            data = np.array([v for k, v in best.items() if k[0] == lift and k[1] == sex])
            raw, sizes = [], []
            for point in grid:
                window = data[np.abs(data[:, 1] / point - 1) <= .06]
                sizes.append(len(window))
                raw.append(np.percentile(window[:, 2] * (point / window[:, 1]) ** (2 / 3), PERCENTILES))
            raw, x = np.array(raw), np.log(np.array(grid) / 80)
            smooth = np.column_stack([
                np.maximum.accumulate(np.exp(np.polyval(np.polyfit(x, np.log(raw[:, j]), 3, w=np.sqrt(sizes)), x)))
                for j in range(len(PERCENTILES))])
            smooth = np.round(smooth * 2) / 2
            assert (np.diff(smooth, axis=1) > 0).all() and (np.diff(smooth, axis=0) >= 0).all()
            references[f'{lift}_{sex}'] = {
                'lifters': len(data), 'minWindow': min(sizes), 'maxScore': round(float(data[:, 0].max()), 2),
                'bodyweightKg': grid, 'kg': smooth.tolist()}
            print(lift, sex, len(data), min(sizes), f'écart max au lissage {np.abs(smooth / raw - 1).max():.1%}')
    commit = subprocess.run(['git', '-C', root, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
    out = {
        'source': 'OpenPowerlifting (domaine public), https://gitlab.com/openpowerlifting/opl-data',
        'sourceCommit': commit,
        'method': f'Compétiteurs raw, 18-39 ans, {len(seen)} fédérations, compétitions depuis 2015. Meilleure barre par '
                  'athlète. Fenêtre de poids ±6 %, percentiles lissés (degré 3 en log du poids), arrondis à 0,5 kg.',
        'percentiles': PERCENTILES, 'references': references}
    text = json.dumps(out, ensure_ascii=False, indent=1)
    text = re.sub(r'\[\s+([\d.,\s]+?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', text)
    with open(target, 'w', encoding='utf8') as handle:
        handle.write(text)


main(*sys.argv[1:3])
