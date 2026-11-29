const OVERLAYS = '.cr-popover, .cr-sc-modal, .cr-dialog-mask, .cr-ae-mask, .cr-lightbox'

export const overlayOpen = () => !!document.querySelector(OVERLAYS)
