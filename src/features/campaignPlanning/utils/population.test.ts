import { getAgeSexBands, getPopulationTotal } from './population';

describe('getAgeSexBands', () => {
  const labels = { female15To49: 'Female 15–49', male15To49: 'Male 15–49' };

  it('lists each age group total, then females and males aged 15–49', () => {
    const population = {
      sum: 300,
      Pyramids: [
        { AgeGroup: '10_14', MalePop: 50, FemalePop: 50, TotalPop: 100 },
        { AgeGroup: '15_19', MalePop: 40.4, FemalePop: 41.2, TotalPop: 81.6 },
        { AgeGroup: '45_49', MalePop: 10.4, FemalePop: 12.1, TotalPop: 22.5 },
        { AgeGroup: '50_54', MalePop: 9, FemalePop: 9, TotalPop: 18 },
        { AgeGroup: '80plus', MalePop: 9.2, FemalePop: 11.1, TotalPop: 20.4 }
      ]
    };
    expect(getAgeSexBands(population, labels)).toEqual([
      { label: '10–14', count: 100 },
      { label: '15–19', count: 82 },
      { label: '45–49', count: 23 },
      { label: '50–54', count: 18 },
      { label: '80+', count: 20 },
      { label: 'Female 15–49', count: 53 },
      { label: 'Male 15–49', count: 51 }
    ]);
    expect(getAgeSexBands(JSON.stringify(population), labels)).toHaveLength(7);
  });

  it('returns no bands when there is no breakdown', () => {
    expect(getAgeSexBands(undefined, labels)).toEqual([]);
    expect(getAgeSexBands({ sum: 10 }, labels)).toEqual([]);
    expect(getAgeSexBands('not json', labels)).toEqual([]);
  });
});

describe('getPopulationTotal', () => {
  it('reads the sum from an object or a JSON string and rounds it', () => {
    expect(getPopulationTotal({ sum: 1234.6 })).toBe(1235);
    expect(getPopulationTotal('{"sum": 980}')).toBe(980);
    expect(getPopulationTotal({ sum: 0 })).toBe(0);
  });

  it('returns nothing when there is no usable sum', () => {
    expect(getPopulationTotal(undefined)).toBeUndefined();
    expect(getPopulationTotal({})).toBeUndefined();
    expect(getPopulationTotal('not json')).toBeUndefined();
  });
});
