import { LocationFeature, LocationPopulation, PopulationAgeGroup } from '../providers/types';

type Population = LocationFeature['properties']['population'];

const parsePopulation = (population: string): LocationPopulation | undefined => {
  try {
    return JSON.parse(population);
  } catch {
    return undefined;
  }
};

const toPopulation = (population: Population): LocationPopulation | undefined =>
  typeof population === 'string' ? parsePopulation(population) : population;

export const getPopulationTotal = (population: Population): number | undefined => {
  const sum = toPopulation(population)?.sum;
  return typeof sum === 'number' ? Math.round(sum) : undefined;
};

const isAged15To49 = (group: PopulationAgeGroup) => {
  const startAge = parseInt(group.AgeGroup, 10);
  return startAge >= 15 && startAge <= 45;
};

const sumOf = (groups: PopulationAgeGroup[], key: 'FemalePop' | 'MalePop') =>
  groups.some(group => typeof group[key] === 'number')
    ? Math.round(groups.reduce((total, group) => total + (group[key] ?? 0), 0))
    : undefined;

export const getAgeSexBands = (
  population: Population,
  labels: { female15To49: string; male15To49: string }
): { label: string; count: number }[] => {
  const groups = toPopulation(population)?.Pyramids ?? [];
  const groups15To49 = groups.filter(isAged15To49);
  const bands = [
    ...groups.map(group => ({
      label: group.AgeGroup.replace('_', '–').replace('plus', '+'),
      count: typeof group.TotalPop === 'number' ? Math.round(group.TotalPop) : undefined
    })),
    { label: labels.female15To49, count: sumOf(groups15To49, 'FemalePop') },
    { label: labels.male15To49, count: sumOf(groups15To49, 'MalePop') }
  ];
  return bands.filter((band): band is { label: string; count: number } => band.count !== undefined);
};
