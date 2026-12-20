export const demoAction = (type) => window.dispatchEvent(new CustomEvent('zs:demo', { detail: type }));
