import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from '@react-pdf/renderer'

import type { CoachPrescription } from '@/lib/coach/prescription-types'
import {
  buildSessionPdfExerciseRows,
  buildSessionPdfHeader,
} from '@/lib/coach/session-pdf-layout'

const styles = StyleSheet.create({
  page: {
    padding: 32,
    fontSize: 11,
    fontFamily: 'Helvetica',
  },
  title: {
    fontSize: 18,
    marginBottom: 6,
    fontWeight: 700,
  },
  meta: {
    marginBottom: 16,
    color: '#444',
  },
  row: {
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e5e5',
    paddingBottom: 10,
  },
  exerciseName: {
    fontSize: 13,
    fontWeight: 700,
    marginBottom: 4,
  },
  sets: {
    marginBottom: 4,
  },
  comment: {
    fontStyle: 'italic',
    color: '#333',
    marginTop: 4,
  },
  image: {
    width: 220,
    height: 165,
    marginTop: 6,
    objectFit: 'cover',
  },
})

export type SessionPdfImageResolver = (
  fileId: string,
) => Promise<string | null>

type SessionPdfDocumentProps = {
  prescription: CoachPrescription
  imageUrlsByFileId: Record<string, string>
  generatedAt?: Date
}

export function SessionPdfDocument({
  prescription,
  imageUrlsByFileId,
  generatedAt = new Date(),
}: SessionPdfDocumentProps) {
  const header = buildSessionPdfHeader(prescription, generatedAt)
  const rows = buildSessionPdfExerciseRows(prescription)

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{header.title}</Text>
        <Text style={styles.meta}>
          {header.dateLabel}
          {header.coachName ? ` · Coach ${header.coachName}` : ''}
          {header.athleteName ? ` · ${header.athleteName}` : ''}
        </Text>
        {rows.map((row) => {
          const line = prescription.coach_prescription_exercises[row.order - 1]
          const fileId = line?.illustration_file_id
          const imageSrc = fileId ? imageUrlsByFileId[fileId] : undefined

          return (
            <View key={`${row.order}-${row.name}`} style={styles.row}>
              <Text style={styles.exerciseName}>
                {row.order}. {row.name}
              </Text>
              <Text style={styles.sets}>{row.setsSummary}</Text>
              {row.targetRpeLines.map((lineText) => (
                <Text key={lineText}>{lineText}</Text>
              ))}
              {row.coachComment ? (
                <Text style={styles.comment}>{row.coachComment}</Text>
              ) : null}
              {imageSrc ? <Image src={imageSrc} style={styles.image} /> : null}
            </View>
          )
        })}
      </Page>
    </Document>
  )
}

export async function downloadCoachSessionPdf(
  prescription: CoachPrescription,
  resolveImage: SessionPdfImageResolver,
  filename: string,
) {
  const imageUrlsByFileId: Record<string, string> = {}

  for (const line of prescription.coach_prescription_exercises) {
    const fileId = line.illustration_file_id
    if (!fileId || imageUrlsByFileId[fileId]) {
      continue
    }
    try {
      const dataUrl = await resolveImage(fileId)
      if (dataUrl) {
        imageUrlsByFileId[fileId] = dataUrl
      }
    } catch {
      // PDF sans image plutôt qu’erreur bloquante
    }
  }

  const blob = await pdf(
    <SessionPdfDocument
      prescription={prescription}
      imageUrlsByFileId={imageUrlsByFileId}
    />,
  ).toBlob()

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}