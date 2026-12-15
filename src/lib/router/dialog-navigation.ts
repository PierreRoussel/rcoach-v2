/** Radix dialog exit animation — wait before navigating to avoid overlapping transitions. */
export const DIALOG_CLOSE_MS = 200

export function waitForDialogClose(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, DIALOG_CLOSE_MS)
  })
}

/** Close a dropdown/menu first, then open a dialog on the next frame (avoids focus fights). */
export function openDialogAfterMenuClose(
  setMenuOpen: (open: boolean) => void,
  setDialogOpen: (open: boolean) => void,
): void {
  setMenuOpen(false)
  window.requestAnimationFrame(() => {
    setDialogOpen(true)
  })
}
