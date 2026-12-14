/** A runtime as a programme prints it: "45 min", "2 h", "2 h 10 min". The notes and the player share it. */
export const runtimeText = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};
