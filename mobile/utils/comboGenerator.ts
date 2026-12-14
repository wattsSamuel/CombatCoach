import type { Combo } from '../repositories/comboRepository';

export type ComboTechnique = {
  name: string;
  category: string;
};

type GenerateComboOptions = {
  techniques: ComboTechnique[];
  savedCombos: Pick<Combo, 'techniques' | 'style' | 'difficulty' | 'favourite'>[];
  style: string;
  difficulty: string;
  favoriteTechniques?: string[];
  length?: number;
  avoidRepeats?: boolean;
  random?: () => number;
};

const sideOf = (name: string) => {
  // Technique names are normalized loosely because custom techniques use free-form names.
  if (/\b(lead|left|switch|jab|parry|catch)\b/i.test(name)) return 'lead';
  if (/\b(rear|right|cross|rear hook|rear uppercut)\b/i.test(name)) return 'rear';
  return 'neutral';
};

function weightedPick<T>(
  candidates: { value: T; weight: number }[],
  random: () => number
) {
  // Select by cumulative weight rather than returning the first "valid" candidate.
  const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  if (total <= 0) return candidates[0]?.value;
  let choice = Math.min(random(), 0.999999999) * total;
  for (const candidate of candidates) {
    choice -= candidate.weight;
    if (choice < 0) return candidate.value;
  }
  return candidates[candidates.length - 1].value;
}

function transitionScore(
  from: ComboTechnique,
  to: ComboTechnique,
  sequence: ComboTechnique[]
) {
  // Hand-written transition rules provide useful defaults before the user has saved combos.
  const side = sideOf(from.name);
  const nextSide = sideOf(to.name);
  let score = 1;

  if (from.name === to.name) score *= 0.08;
  if (sequence.length >= 2 && sequence[sequence.length - 2]?.category === to.category) score *= 0.65;
  if (sequence.filter(technique => technique.name === to.name).length >= 2) score *= 0.2;

  if (from.category === 'Defence') score *= 2.4;
  if (from.category === 'Footwork') score *= 2;
  if (to.category === 'Defence') score *= 0.45;
  if (to.category === 'Footwork') score *= 0.4;

  if (side !== 'neutral' && nextSide !== 'neutral' && side !== nextSide) score *= 2.2;
  if (side === nextSide && side !== 'neutral') score *= 0.55;

  if (from.category === 'Punches' && to.category === 'Kicks') score *= 1.45;
  if (from.category === 'Kicks' && to.category === 'Punches') score *= 1.8;
  if (from.category === 'Clinch' && ['Knees', 'Elbows', 'Clinch'].includes(to.category)) {
    score *= 2.3;
  }
  if (from.category === 'Kicks' && to.category === 'Kicks') score *= 0.7;
  if (from.category === 'Punches' && to.category === 'Punches') score *= 1.35;

  if (/\b(flying|spinning)\b/i.test(to.name)) score *= 0.35;
  if (/\b(body)\b/i.test(from.name) && /(?:hook|uppercut)/i.test(to.name)) score *= 1.4;
  return Math.max(score, 0.01);
}

export function generateCombo({
  techniques,
  savedCombos,
  style,
  difficulty,
  favoriteTechniques = [],
  length: requestedLength,
  avoidRepeats = true,
  random = Math.random,
}: GenerateComboOptions): string[] {
  if (techniques.length === 0) return [];

  const lengthByDifficulty: Record<string, number> = {
    Beginner: 4,
    Intermediate: 5,
    Advanced: 6,
  };
  const length = Math.min(
    Math.max(1, requestedLength ?? lengthByDifficulty[difficulty] ?? 4 + Math.floor(random() * 3)),
    avoidRepeats ? techniques.length : 12
  );
  const relevantCombos = savedCombos.filter(combo =>
    style === 'All styles' || combo.style === style || combo.style === 'All styles'
  );
  const transitions = new Map<string, number>();
  const starts = new Map<string, number>();

  // Saved and favorited combos train a small Markov model for starting and transition preferences.
  for (const combo of relevantCombos) {
    const multiplier = (combo.favourite ? 3 : 1) *
      (!difficulty || combo.difficulty === difficulty ? 2 : 1);
    if (combo.techniques.length > 0) {
      starts.set(combo.techniques[0], (starts.get(combo.techniques[0]) ?? 0) + multiplier);
    }
    for (let index = 1; index < combo.techniques.length; index += 1) {
      const key = `${combo.techniques[index - 1]}\0${combo.techniques[index]}`;
      transitions.set(key, (transitions.get(key) ?? 0) + multiplier);
    }
  }

  const favorites = new Set(favoriteTechniques);
  const starter = weightedPick(
    techniques.map(technique => ({
      value: technique,
      weight:
        1 +
        (starts.get(technique.name) ?? 0) * 1.5 +
        (favorites.has(technique.name) ? 1.5 : 0) +
        (technique.category === 'Punches' ? 2 : 0) +
        (technique.category === 'Defence' ? -0.65 : 0),
    })),
    random
  );
  if (!starter) return [];

  const sequence = [starter];
  // Combine learned transition frequency with combat-flow rules for every next step.
  while (sequence.length < length) {
    const previous = sequence[sequence.length - 1];
    const candidates = techniques.length > 1 && (avoidRepeats || sequence.length > 0)
      ? techniques.filter(technique => technique.name !== previous.name)
      : techniques;
    const uniqueCandidates = avoidRepeats
      ? candidates.filter(candidate => !sequence.some(step => step.name === candidate.name))
      : candidates;
    const next = weightedPick(
      (uniqueCandidates.length > 0 ? uniqueCandidates : candidates).map(technique => {
        const learned = transitions.get(`${previous.name}\0${technique.name}`) ?? 0;
        return {
          value: technique,
          weight:
            transitionScore(previous, technique, sequence) *
            (1 + learned * 2.5) *
            (favorites.has(technique.name) ? 1.2 : 1),
        };
      }),
      random
    );
    if (!next) break;
    sequence.push(next);
  }

  return sequence.map(technique => technique.name);
}
