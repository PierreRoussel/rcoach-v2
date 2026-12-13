export type AppleLatestReceiptInfo = {
  product_id?: string
  original_transaction_id?: string
  transaction_id?: string
  expires_date_ms?: string
  cancellation_date_ms?: string
}

export type AppleVerifyReceiptResponse = {
  status: number
  environment?: string
  latest_receipt_info?: AppleLatestReceiptInfo[]
  receipt?: {
    bundle_id?: string
    in_app?: AppleLatestReceiptInfo[]
  }
}

export const APPLE_VERIFY_RECEIPT_SANDBOX_STATUS = 21007
export const APPLE_VERIFY_RECEIPT_OK = 0

export function pickLatestAppleSubscription(
  body: AppleVerifyReceiptResponse,
  productId: string,
): AppleLatestReceiptInfo | null {
  const rows = [
    ...(body.latest_receipt_info ?? []),
    ...(body.receipt?.in_app ?? []),
  ].filter((row) => row.product_id === productId && !row.cancellation_date_ms)

  if (rows.length === 0) {
    return null
  }

  return rows.reduce((latest, row) => {
    const latestExpiry = Number.parseInt(latest.expires_date_ms ?? '0', 10)
    const rowExpiry = Number.parseInt(row.expires_date_ms ?? '0', 10)
    return rowExpiry >= latestExpiry ? row : latest
  })
}

export function isAppleSandboxRetryStatus(status: number) {
  return status === APPLE_VERIFY_RECEIPT_SANDBOX_STATUS
}
