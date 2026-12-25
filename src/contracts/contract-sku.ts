const MONTHS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^0-9a-zA-Z]/g, '');

/** Same shape the Expo form has always produced: concept, date, client. */
export const contractSku = (
  concept: string,
  eventDate: string,
  clientName: string,
) => {
  const [year, month, day] = eventDate.split('-');
  return `${normalize(concept).toLowerCase()}${day}${MONTHS[Number(month) - 1]}${year.slice(-2)}${normalize(clientName)}`;
};
