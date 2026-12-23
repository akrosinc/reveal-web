import { Site } from '../providers/types';
import { distance } from '@turf/turf';
import {
  formatDistance,
  getAddableTypeIds,
  getPointSiteBoundary,
  getPolygonCenter,
  getRouteDistance,
  getSiteAnchor,
  getSiteCenter,
  getSegmentOutsidePoints,
  getSiteGroups,
  getSnapSegments,
  isPointInside,
  isPolygonInside,
  isSelfIntersecting,
  Position,
  removeSiteLocations,
  toCustomLocationRequest,
  toPolygon,
  toSites
} from './sites';
import { CustomLocation, LocationFeature } from '../providers/types';

const square: GeoJSON.Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0]
    ]
  ]
};

const site = (typeId: string, geometry: Site['geometry']): Site => ({
  identifier: typeId,
  name: `${typeId} site`,
  typeId,
  geometry,
  locations: [{ type: 'Point', coordinates: [1, 1] }]
});

describe('getSiteGroups', () => {
  it('counts the added sites per group and type', () => {
    const [polygonGroup, pointGroup] = getSiteGroups([site('static', 'polygon'), site('mobile', 'point')]);
    expect(polygonGroup.label).toBe('Outreach, static, H2R');
    expect(polygonGroup.mapped).toBe(1);
    expect(polygonGroup.target).toBe(0);
    expect(polygonGroup.types.find(type => type.label === 'Static sites')?.count).toBe(1);
    expect(pointGroup.sites).toEqual([{ identifier: 'mobile', name: 'mobile site', type: 'Mobile', isMapped: true }]);
  });

  it('counts a site as mapped only when it has at least one point', () => {
    const [polygonGroup] = getSiteGroups([
      { ...site('outreach', 'polygon'), locations: [] },
      {
        ...site('static', 'polygon'),
        locations: [
          { type: 'Point', coordinates: [1, 1] },
          { type: 'Point', coordinates: [2, 2] }
        ]
      }
    ]);
    expect(polygonGroup.mapped).toBe(1);
    expect(polygonGroup.sites.map(item => item.isMapped)).toEqual([false, true]);
  });

  it('adds up the target of each type in the group', () => {
    const [polygonGroup, pointGroup] = getSiteGroups([site('mobile', 'point')], { mobile: 12, school_hpv: 10 });
    expect(polygonGroup.target).toBe(0);
    expect(pointGroup.mapped).toBe(1);
    expect(pointGroup.target).toBe(22);
    expect(pointGroup.types.map(type => type.target)).toEqual([12, 10]);
  });

  it('uses the added counts instead of the sites when they are passed', () => {
    const [polygonGroup, pointGroup] = getSiteGroups(
      [site('static', 'polygon')],
      { outreach: 9 },
      { outreach: 4, h2r: 3 }
    );
    expect([polygonGroup.mapped, polygonGroup.target]).toEqual([7, 9]);
    expect(polygonGroup.types.map(type => type.count)).toEqual([4, 0, 3]);
    expect(pointGroup.mapped).toBe(0);
  });

  it('starts at zero without sites', () => {
    expect(getSiteGroups([]).map(group => [group.mapped, group.target])).toEqual([
      [0, 0],
      [0, 0]
    ]);
  });
});

describe('getSnapSegments', () => {
  it('splits polygon rings into edges', () => {
    expect(getSnapSegments([square])).toHaveLength(4);
    expect(getSnapSegments([square])[0]).toEqual([0, 0, 10, 0]);
  });
});

describe('inside checks', () => {
  const inner: Position[] = [
    [2, 2],
    [8, 2],
    [8, 8]
  ];

  it('accepts a point inside and rejects one outside', () => {
    expect(isPointInside([5, 5], square)).toBe(true);
    expect(isPointInside([15, 5], square)).toBe(false);
  });

  it('accepts a polygon inside, also when it touches the boundary', () => {
    expect(isPolygonInside(inner, square)).toBe(true);
    expect(
      isPolygonInside(
        [
          [0, 0],
          [10, 0],
          [5, 5]
        ],
        square
      )
    ).toBe(true);
  });

  it('rejects a polygon that leaves the area', () => {
    expect(
      isPolygonInside(
        [
          [2, 2],
          [14, 2],
          [8, 8]
        ],
        square
      )
    ).toBe(false);
  });

  it('finds crossing boundary lines', () => {
    expect(isSelfIntersecting(inner)).toBe(false);
    expect(
      isSelfIntersecting([
        [0, 0],
        [4, 4],
        [4, 0],
        [0, 4]
      ])
    ).toBe(true);
  });

  it('closes the ring', () => {
    expect(toPolygon(inner).coordinates[0]).toHaveLength(4);
  });

  it('finds the part of a line that leaves the area', () => {
    const notch: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [6, 10],
          [6, 4],
          [4, 4],
          [4, 10],
          [0, 10],
          [0, 0]
        ]
      ]
    };
    expect(getSegmentOutsidePoints([1, 1], [9, 1], notch)).toEqual([]);
    expect(getSegmentOutsidePoints([0, 0], [10, 0], notch)).toEqual([]);
    expect(getSegmentOutsidePoints([2, 8], [8, 8], notch)).toEqual([[5, 8]]);
  });
});

describe('getPointSiteBoundary', () => {
  it('draws a closed circle with every corner at the radius in meters', () => {
    const center: Position = [28.3467, -15.4123];
    const ring = getPointSiteBoundary(center, 1000).coordinates[0];

    expect(ring[0]).toEqual(ring[ring.length - 1]);
    ring.forEach(position => expect(distance(center, position, { units: 'meters' })).toBeCloseTo(1000, 0));
  });
});

describe('getAddableTypeIds', () => {
  it('only allows types with a target above their added sites', () => {
    const [polygonGroup, pointGroup] = getSiteGroups([site('static', 'polygon')], { outreach: 2, static: 1 });
    expect(getAddableTypeIds(polygonGroup)).toEqual(['outreach']);
    expect(getAddableTypeIds(pointGroup)).toEqual([]);
  });
});

describe('getSiteAnchor', () => {
  it('uses the first point of the site', () => {
    expect(getSiteAnchor(site('static', 'polygon'))).toEqual([1, 1]);
  });

  it('falls back to the first corner of the boundary when the site has no point', () => {
    expect(getSiteAnchor({ ...site('static', 'polygon'), locations: [], boundary: square })).toEqual([0, 0]);
  });
});

describe('getPolygonCenter', () => {
  it('returns the center of a polygon', () => {
    const center = getPolygonCenter(square) as Position;
    expect(center[0]).toBeCloseTo(5);
    expect(center[1]).toBeCloseTo(5);
  });

  it('weighs the parts of a multipolygon by their size', () => {
    const small = [
      [
        [20, 0],
        [21, 0],
        [21, 1],
        [20, 1],
        [20, 0]
      ]
    ];
    const center = getPolygonCenter({ type: 'MultiPolygon', coordinates: [square.coordinates, small] }) as Position;
    expect(center[0]).toBeGreaterThan(5);
    expect(center[0]).toBeLessThan(5.3);
  });

  it('returns nothing for a shape without an area', () => {
    expect(getPolygonCenter({ type: 'Point', coordinates: [1, 1] })).toBeUndefined();
  });
});

describe('getSiteCenter', () => {
  it('returns the center of the site boundary', () => {
    const center = getSiteCenter({ ...site('static', 'point'), boundary: getPointSiteBoundary([5, 6], 1000) });
    expect(center[0]).toBeCloseTo(5, 4);
    expect(center[1]).toBeCloseTo(6, 4);
  });

  it('uses the site point when the site has no boundary', () => {
    expect(getSiteCenter(site('static', 'point'))).toEqual([1, 1]);
  });
});

describe('getRouteDistance', () => {
  it('adds the gaps between the points and the nearest road to the road distance', () => {
    const waypoints = [{ distance: 174 }, { distance: 2015 }];
    expect(getRouteDistance({ code: 'Ok', routes: [{ distance: 14000 }], waypoints })).toBe(16189);
  });

  it('returns nothing when there is no route', () => {
    expect(getRouteDistance({ code: 'NoRoute', routes: [] })).toBeUndefined();
    expect(getRouteDistance({ code: 'NoSegment' })).toBeUndefined();
  });
});

describe('formatDistance', () => {
  it('shows meters below 1 km and kilometers above', () => {
    expect(formatDistance(849.6)).toBe('850 m');
    expect(formatDistance(999.7)).toBe('1.00 km');
    expect(formatDistance(3421)).toBe('3.42 km');
  });
});

describe('toCustomLocationRequest', () => {
  it('sends the site with its backend type, levels, boundary and points', () => {
    const polygonSite: Site = { ...site('h2r', 'polygon'), boundary: square };
    expect(toCustomLocationRequest(polygonSite, 'catchment-1')).toEqual({
      parentLocationIdentifier: 'catchment-1',
      locationSubtype: 'H2R',
      name: 'h2r site',
      boundaryGeographicLevelName: 'site',
      pointGeographicLevelName: 'sitepoint',
      locationBoundary: square,
      points: [{ type: 'Point', coordinates: [1, 1] }]
    });
  });

  it('sends the added tag of the site type only for a new site', () => {
    expect(toCustomLocationRequest({ ...site('mobile', 'point'), identifier: '' }, 'catchment-1').tagName).toBe(
      'sites_mobile_added'
    );
    expect(toCustomLocationRequest(site('mobile', 'point'), 'catchment-1').tagName).toBeUndefined();
  });

  it('preserves the HPV subtype when editing a combined school HPV site', () => {
    const hpvSite = { ...site('school_hpv', 'point'), identifier: 'site-1', subtype: 'HPV' as const };
    expect(toCustomLocationRequest(hpvSite, 'catchment-1').locationSubtype).toBe('HPV');
  });
});

describe('toSites', () => {
  const location = (
    identifier: string,
    geometry: GeoJSON.Geometry,
    parentIdentifier: string,
    locationSubtype: CustomLocation['properties']['locationSubtype'] = 'OUTREACH'
  ): CustomLocation => ({ identifier, geometry, properties: { name: identifier, locationSubtype, parentIdentifier } });
  const point = (x: number): GeoJSON.Point => ({ type: 'Point', coordinates: [x, 1] });

  it('groups each boundary with its own points', () => {
    const sites = toSites([
      location('site-a', square, 'catchment-1'),
      location('site-a point 1', point(1), 'site-a'),
      location('site-b', square, 'catchment-1', 'MOBILE'),
      location('site-a point 2', point(2), 'site-a'),
      location('site-b point 1', point(3), 'site-b', 'MOBILE')
    ]);

    expect(sites).toEqual([
      {
        identifier: 'site-a',
        name: 'site-a',
        typeId: 'outreach',
        geometry: 'polygon',
        locations: [point(1), point(2)],
        boundary: square
      },
      {
        identifier: 'site-b',
        name: 'site-b',
        typeId: 'mobile',
        geometry: 'point',
        locations: [point(3)],
        boundary: square,
        radius: 1000
      }
    ]);
  });

  it('includes HPV sites in the combined school HPV type and preserves their subtype', () => {
    expect(toSites([location('hpv-site', square, 'catchment-1', 'HPV')])).toEqual([
      {
        identifier: 'hpv-site',
        name: 'hpv-site',
        typeId: 'school_hpv',
        subtype: 'HPV',
        geometry: 'point',
        locations: [],
        boundary: square,
        radius: 1000
      }
    ]);
  });
});

describe('removeSiteLocations', () => {
  const location = (identifier: string, geographicLevel: string, locationSubtype?: 'OUTREACH'): LocationFeature => ({
    identifier,
    type: 'Feature',
    geometry: square,
    properties: {
      name: identifier,
      geographicLevel,
      parentIdentifier: 'catchment',
      childrenNumber: 0,
      locationSubtype,
      id: identifier,
      metadata: []
    },
    ancestry: []
  });

  it('keeps areas and drops sites, site points and custom locations', () => {
    const locations = [
      location('catchment', 'catchment'),
      location('site', 'site'),
      location('point', 'sitepoint'),
      location('custom', 'catchment', 'OUTREACH'),
      location('upper', 'SITE')
    ];
    expect(removeSiteLocations(locations).map(item => item.identifier)).toEqual(['catchment']);
  });
});
