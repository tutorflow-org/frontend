export const productName = import.meta.env.VITE_PRODUCT_NAME || 'TutorFlow'
export const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || null
export const browserZone = detectedZone ?? 'UTC'
