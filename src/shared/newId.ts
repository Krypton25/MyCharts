// Id of something saved in the profile (a drawing, an alert, a list): sortable by date, unique enough for one person
export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
