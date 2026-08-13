export const isValidISBN = (isbn: string): boolean => {
  const cleanIsbn = isbn.replace(/[- ]/g, '');

  if (cleanIsbn.length === 10) {
    return isValidISBN10(cleanIsbn);
  } else if (cleanIsbn.length === 13) {
    return isValidISBN13(cleanIsbn);
  }

  return false;
};

const isValidISBN10 = (isbn: string): boolean => {
  if (!/^[0-9]{9}[0-9X]$/i.test(isbn)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(isbn.charAt(i), 10) * (10 - i);
  }

  let checksum: number | string = 11 - (sum % 11);
  if (checksum === 10) checksum = 'X';
  if (checksum === 11) checksum = '0';

  return checksum.toString() === isbn.charAt(9).toUpperCase();
};

const isValidISBN13 = (isbn: string): boolean => {
  if (!/^[0-9]{13}$/.test(isbn)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(isbn.charAt(i), 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  let checksum = 10 - (sum % 10);
  if (checksum === 10) checksum = 0;

  return checksum.toString() === isbn.charAt(12);
};
