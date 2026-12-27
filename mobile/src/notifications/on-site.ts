/** Areas that only the website has: an alert about them opens there. */
const area = /^\/app\/(imports|reconciliation|reports|connections)(?=[/?]|$)/;
export const onSite = (href: string) => area.test(href);
