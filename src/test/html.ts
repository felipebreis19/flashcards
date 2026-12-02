export const text = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')
