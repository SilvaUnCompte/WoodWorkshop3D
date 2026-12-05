export const formatArea = (m2: number): string => `${m2.toFixed(2)} m²`;

/** Prices are in euros. */
export const formatPrice = (value: number): string =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(value);
