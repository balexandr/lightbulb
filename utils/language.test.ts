import { isLikelySpanish } from './language';

describe('isLikelySpanish', () => {
  it.each([
    "Bally's presenta una demanda contra los A's por problemas con el estadio",
    'Una iglesia del sur de San Diego ofrece apoyo a inmigrantes que necesitan ayuda legal',
    'Tribunal federal dictaminó que los californianos no pueden portar armas abiertamente en cualquier lugar del estado',
  ])('spots a Spanish headline: %s', title => expect(isLikelySpanish(title)).toBe(true));

  it.each([
    "Bally's files lawsuit against the A's over Vegas stadium issues",
    'Los Angeles and Las Vegas mayors meet in El Paso',
    'A day at La Brea: how Los Feliz and El Segundo fought the fires',
    '',
  ])('leaves an English headline alone: %s', title => expect(isLikelySpanish(title)).toBe(false));
});
