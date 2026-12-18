import { Link } from '@tanstack/react-router'

import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import type { CalculatorToolContent } from '@/content/marketing/calculators'
import { activityMultiplierRows, buildCalculatorExample } from '@/lib/marketing/calculator-method'

type CalculatorMethodSectionProps = {
  tool: CalculatorToolContent
}

/** « Comment est-ce calculé ? » : formule, coefficients, exemple chiffré, limites et sources. */
export function CalculatorMethodSection({ tool }: CalculatorMethodSectionProps) {
  const { method } = tool
  const example = buildCalculatorExample(tool.id, method.example)
  const headingId = `${tool.id}-methode`

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto max-w-3xl px-5 pb-4"
      data-testid="calculator-method"
    >
      <MarketingReveal variant="up">
        <div className="prose prose-neutral max-w-none dark:prose-invert prose-headings:font-display prose-headings:font-black prose-a:text-brand-accent">
          <h2 id={headingId}>Comment est-ce calculé ?</h2>
          <p>{method.intro}</p>

          <div className="not-prose space-y-2 rounded-[20px] bg-surface p-5">
            {method.formulas.map((formula) => (
              <p key={formula.label} className="text-sm text-text2">
                <span className="font-semibold text-foreground">{formula.label} : </span>
                <code className="font-mono text-[0.95em] text-foreground">{formula.expression}</code>
              </p>
            ))}
          </div>

          <ul>
            {method.variables.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          {method.showActivityTable ? (
            <>
              <h3>Coefficients d’activité</h3>
              <div className="overflow-x-auto">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Niveau</th>
                      <th scope="col">Description</th>
                      <th scope="col">Coefficient</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activityMultiplierRows().map((row) => (
                      <tr key={row.level}>
                        <td>{row.label}</td>
                        <td>{row.description}</td>
                        <td>× {row.multiplier}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          <h3>Exemple chiffré</h3>
          <p>{example.profile}.</p>
          <ol data-testid="calculator-method-example">
            {example.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>
            Résultat affiché : <strong>{example.result}</strong>.
          </p>

          <h3>Limites de l’estimation</h3>
          <ul>
            {method.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>

          <h3>Sources</h3>
          <ul>
            {method.sources.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>

          <h3>À lire aussi</h3>
          <ul>
            {method.related.map((link) => (
              <li key={link.to}>
                <Link to={link.to}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      </MarketingReveal>
    </section>
  )
}
