/** Change the product name here, or with VITE_APP_NAME at build time. */
export const APP_NAME: string = import.meta.env?.VITE_APP_NAME || 'ovnis'
/** Optional default address of your own AI backend (see server/). Never put provider keys here. */
export const DEFAULT_BACKEND: string = import.meta.env?.VITE_BACKEND_URL || ''
export const DEFAULT_GOOGLE_CLIENT_ID: string = import.meta.env?.VITE_GOOGLE_CLIENT_ID || ''
export const BACKUP_FORMAT = 'ovnis-backup'
/** Backups made before the app was renamed still open. */
export const OLD_BACKUP_FORMAT = 'atelier-backup'
