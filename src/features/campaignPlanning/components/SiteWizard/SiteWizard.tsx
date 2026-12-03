import { GeoJSONSource, Map, MapMouseEvent } from 'mapbox-gl';
import { FormEvent, PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsArrowCounterclockwise, BsCheckLg, BsX } from 'react-icons/bs';
import { POINT_SITE_RADIUS_M, SITE_COLOR, SITE_SNAP_TOLERANCE_PX, SITE_TYPES } from '../../constants';
import { Site, SiteGeometry } from '../../providers/types';
import {
  getPointSiteBoundary,
  getSegmentOutsidePoints,
  getSnapSegments,
  isPointInside,
  isPolygonInside,
  isSelfIntersecting,
  Position,
  snapPosition,
  toPolygon
} from '../../utils/sites';
import styles from './SiteWizard.module.css';

type Step = 'details' | 'boundary' | 'location';

const STEPS: Record<SiteGeometry, Step[]> = {
  point: ['details', 'location'],
  polygon: ['details', 'boundary', 'location']
};

const EDIT_STEPS: Step[] = ['location'];

const DRAFT_SOURCE = 'campaign-site-draft';

const EDGE_TOLERANCE_PX = 2;

const EMPTY_DRAFT: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

const feature = (geometry: GeoJSON.Geometry, kind: string): GeoJSON.Feature => ({
  type: 'Feature',
  geometry,
  properties: { kind }
});

const drawDraft = (map: Map, data: GeoJSON.FeatureCollection) => {
  try {
    const source = map.getSource(DRAFT_SOURCE) as GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource(DRAFT_SOURCE, { type: 'geojson', data });
    map.addLayer({
      id: `${DRAFT_SOURCE}-fill`,
      type: 'fill',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'boundary'],
      paint: { 'fill-color': SITE_COLOR, 'fill-opacity': 0.18 }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-line`,
      type: 'line',
      source: DRAFT_SOURCE,
      filter: ['in', ['get', 'kind'], ['literal', ['boundary', 'path']]],
      paint: { 'line-color': SITE_COLOR, 'line-width': 2 }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-preview`,
      type: 'line',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'preview'],
      paint: { 'line-color': SITE_COLOR, 'line-width': 2, 'line-dasharray': [2, 2] }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-outside`,
      type: 'line',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'outside'],
      paint: { 'line-color': '#e5484d', 'line-width': 2, 'line-dasharray': [2, 2] }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-closing`,
      type: 'line',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'closing'],
      paint: { 'line-color': SITE_COLOR, 'line-width': 1.5, 'line-opacity': 0.45, 'line-dasharray': [2, 2] }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-vertex`,
      type: 'circle',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'vertex'],
      paint: { 'circle-radius': 4, 'circle-color': '#fff', 'circle-stroke-color': SITE_COLOR, 'circle-stroke-width': 2 }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-first`,
      type: 'circle',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'first'],
      paint: { 'circle-radius': 6, 'circle-color': SITE_COLOR, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-snap`,
      type: 'circle',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'snap'],
      paint: {
        'circle-radius': 7,
        'circle-color': 'rgba(0, 0, 0, 0)',
        'circle-stroke-color': '#e5484d',
        'circle-stroke-width': 2
      }
    });
    map.addLayer({
      id: `${DRAFT_SOURCE}-location`,
      type: 'circle',
      source: DRAFT_SOURCE,
      filter: ['==', ['get', 'kind'], 'location'],
      paint: { 'circle-radius': 7, 'circle-color': SITE_COLOR, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 }
    });
  } catch {
    return;
  }
};

const removeDraft = (map: Map) => {
  try {
    map
      .getStyle()
      .layers?.filter(layer => layer.id.startsWith(DRAFT_SOURCE))
      .forEach(layer => map.removeLayer(layer.id));
    if (map.getSource(DRAFT_SOURCE)) map.removeSource(DRAFT_SOURCE);
  } catch {
    return;
  }
};

interface Props {
  map: Map;
  geometry: SiteGeometry;
  areaName: string;
  catchment?: GeoJSON.Geometry;
  snapGeometries: GeoJSON.Geometry[];
  site?: Site;
  typeIds?: string[];
  onSave: (site: Site) => Promise<void>;
  onClose: () => void;
}

const SiteWizard = ({ map, geometry, areaName, catchment, snapGeometries, site, typeIds, onSave, onClose }: Props) => {
  const { t } = useTranslation();
  const steps = site ? EDIT_STEPS : STEPS[geometry];
  const allowsManyPoints = geometry === 'polygon';
  const types = useMemo(() => SITE_TYPES.filter(type => type.geometry === geometry), [geometry]);
  const [step, setStep] = useState<Step>(steps[0]);
  const [name, setName] = useState(site?.name ?? '');
  const [typeId, setTypeId] = useState(site?.typeId ?? '');
  const [vertices, setVertices] = useState<Position[]>(() =>
    site?.geometry === 'polygon' && site.boundary ? (site.boundary.coordinates[0].slice(0, -1) as Position[]) : []
  );
  const [isClosed, setIsClosed] = useState(site?.geometry === 'polygon');
  const [locations, setLocations] = useState<Position[]>(
    () => site?.locations.map(location => location.coordinates as Position) ?? []
  );
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const card = useRef<HTMLFormElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isMoving, setIsMoving] = useState(false);
  const stopMoving = useRef<() => void>();
  const drag = useRef<{ index: number; position: Position }>();
  const segments = useMemo(() => getSnapSegments(snapGeometries), [snapGeometries]);
  const catchmentSegments = useMemo(() => (catchment ? getSnapSegments([catchment]) : []), [catchment]);
  const isLineInside = useCallback(
    (from: Position, to: Position) =>
      !!catchment &&
      getSegmentOutsidePoints(from, to, catchment).every(
        point => !!snapPosition(map, point, catchmentSegments, EDGE_TOLERANCE_PX)
      ),
    [map, catchment, catchmentSegments]
  );
  const draft = useRef<GeoJSON.FeatureCollection>(EMPTY_DRAFT);
  const stepIndex = steps.indexOf(step);
  const isLastStep = stepIndex === steps.length - 1;
  const canContinue =
    (step === 'details' && !!name.trim() && !!typeId) ||
    (step === 'boundary' && isClosed) ||
    (step === 'location' && !!locations.length);

  const render = useCallback(
    (cursor?: Position, snapped?: Position, isOutside?: boolean, points: Position[] = locations) => {
      const features: GeoJSON.Feature[] = [];
      if (isClosed) features.push(feature(toPolygon(vertices), 'boundary'));
      else if (vertices.length > 1) features.push(feature({ type: 'LineString', coordinates: vertices }, 'path'));
      if (!isClosed && step === 'boundary' && cursor && vertices.length) {
        features.push(
          feature(
            { type: 'LineString', coordinates: [vertices[vertices.length - 1], cursor] },
            isOutside ? 'outside' : 'preview'
          )
        );
        if (vertices.length > 1)
          features.push(feature({ type: 'LineString', coordinates: [cursor, vertices[0]] }, 'closing'));
      }
      if (step === 'boundary')
        vertices.forEach((vertex, index) =>
          features.push(feature({ type: 'Point', coordinates: vertex }, index || isClosed ? 'vertex' : 'first'))
        );
      if (snapped) features.push(feature({ type: 'Point', coordinates: snapped }, 'snap'));
      points.forEach(point => features.push(feature({ type: 'Point', coordinates: point }, 'location')));
      draft.current = { type: 'FeatureCollection', features };
      drawDraft(map, draft.current);
    },
    [map, step, vertices, isClosed, locations]
  );

  const canFinish = step === 'boundary' && !isClosed && vertices.length > 2;

  const finish = useCallback(() => {
    if (!catchment) return;
    if (isSelfIntersecting(vertices)) setError(t('campaignPlanning.siteBoundaryCrosses'));
    else if (!isLineInside(vertices[vertices.length - 1], vertices[0]))
      setError(t('campaignPlanning.siteLineOutside', { name: areaName }));
    else if (!isPolygonInside(vertices, catchment))
      setError(t('campaignPlanning.siteBoundaryOutside', { name: areaName }));
    else {
      setIsClosed(true);
      setError('');
    }
  }, [vertices, catchment, isLineInside, areaName, t]);

  useEffect(() => {
    const redraw = () => drawDraft(map, draft.current);
    map.on('style.load', redraw);
    return () => {
      map.off('style.load', redraw);
      removeDraft(map);
    };
  }, [map]);

  useEffect(() => {
    render();
    if (step === 'details' || !catchment) return;
    const canvas = map.getCanvas();
    canvas.style.cursor = 'crosshair';
    map.doubleClickZoom.disable();

    const container = geometry === 'polygon' ? toPolygon(vertices) : catchment;
    const outsideMessage =
      geometry === 'polygon'
        ? t('campaignPlanning.siteOutsideBoundary')
        : t('campaignPlanning.siteOutsideCatchment', { name: areaName });

    const getPointIndex = (event: MapMouseEvent) =>
      step === 'location'
        ? locations.findIndex(point => map.project(point).dist(event.point) <= SITE_SNAP_TOLERANCE_PX)
        : -1;

    const getTarget = (event: MapMouseEvent) => {
      const position: Position = [event.lngLat.lng, event.lngLat.lat];
      if (step !== 'boundary' || isClosed) return { position };
      if (vertices.length > 2 && map.project(vertices[0]).dist(event.point) <= SITE_SNAP_TOLERANCE_PX) {
        return { position: vertices[0], snapped: vertices[0], closes: true };
      }
      const snapped = snapPosition(map, position, segments);
      return { position: snapped ?? position, snapped };
    };

    const startDrag = (event: MapMouseEvent) => {
      const index = getPointIndex(event);
      if (index < 0) return;
      event.preventDefault();
      map.dragPan.disable();
      drag.current = { index, position: locations[index] };
    };

    const stopDrag = () => {
      if (!drag.current) return;
      const { index, position } = drag.current;
      drag.current = undefined;
      map.dragPan.enable();
      setLocations(current => current.map((point, pointIndex) => (pointIndex === index ? position : point)));
    };

    const move = (event: MapMouseEvent) => {
      if (drag.current) {
        const position: Position = [event.lngLat.lng, event.lngLat.lat];
        if (!isPointInside(position, container)) {
          setError(outsideMessage);
          return;
        }
        const { index } = drag.current;
        drag.current = { index, position };
        render(
          undefined,
          undefined,
          undefined,
          locations.map((point, pointIndex) => (pointIndex === index ? position : point))
        );
        setError('');
        return;
      }
      if (step === 'location') canvas.style.cursor = getPointIndex(event) >= 0 ? 'move' : 'crosshair';
      const { position, snapped, closes } = getTarget(event);
      const last = vertices[vertices.length - 1];
      render(position, snapped, step === 'boundary' && !isClosed && !closes && !!last && !isLineInside(last, position));
    };

    const click = (event: MapMouseEvent) => {
      const { position, snapped, closes } = getTarget(event);
      if (step === 'location') {
        if (getPointIndex(event) >= 0) return;
        if (!isPointInside(position, container)) {
          setError(outsideMessage);
          return;
        }
        setLocations(current => (allowsManyPoints ? [...current, position] : [position]));
        setError('');
        return;
      }
      if (isClosed) return;
      if (closes) {
        finish();
        return;
      }
      const last = vertices[vertices.length - 1];
      if (last && map.project(last).dist(event.point) <= SITE_SNAP_TOLERANCE_PX) return;
      if (last && !isLineInside(last, position)) {
        setError(t('campaignPlanning.siteLineOutside', { name: areaName }));
        return;
      }
      if (!snapped && !isPointInside(position, catchment)) {
        setError(t('campaignPlanning.siteCornerOutside', { name: areaName }));
        return;
      }
      setVertices(current => [...current, position]);
      setError('');
    };

    const doubleClick = (event: MapMouseEvent) => {
      event.preventDefault();
      if (step === 'boundary' && !isClosed && vertices.length > 2) finish();
    };

    const keyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || step !== 'boundary' || isClosed || vertices.length < 3) return;
      if (event.target instanceof Element && event.target.closest('button, input, select, textarea')) return;
      event.preventDefault();
      finish();
    };

    map.on('mousedown', startDrag);
    map.on('mousemove', move);
    map.on('click', click);
    map.on('dblclick', doubleClick);
    document.addEventListener('mouseup', stopDrag);
    document.addEventListener('keydown', keyDown);
    return () => {
      map.off('mousedown', startDrag);
      map.off('mousemove', move);
      map.off('click', click);
      map.off('dblclick', doubleClick);
      document.removeEventListener('mouseup', stopDrag);
      document.removeEventListener('keydown', keyDown);
      if (drag.current) {
        drag.current = undefined;
        map.dragPan.enable();
      }
      canvas.style.cursor = '';
      map.doubleClickZoom.enable();
    };
  }, [
    map,
    render,
    finish,
    isLineInside,
    step,
    vertices,
    isClosed,
    locations,
    allowsManyPoints,
    catchment,
    segments,
    geometry,
    areaName,
    t
  ]);

  useEffect(() => () => stopMoving.current?.(), []);

  useEffect(() => {
    const element = card.current;
    const parent = element?.offsetParent;
    if (!element || !parent || typeof ResizeObserver === 'undefined') return;
    const keepInside = () => {
      const rect = element.getBoundingClientRect();
      const bounds = parent.getBoundingClientRect();
      const x = Math.min(0, bounds.right - rect.right) || Math.max(0, bounds.left - rect.left);
      const y = Math.min(0, bounds.bottom - rect.bottom) || Math.max(0, bounds.top - rect.top);
      if (x || y) setOffset(current => ({ x: current.x + x, y: current.y + y }));
    };
    const observer = new ResizeObserver(keepInside);
    observer.observe(element);
    window.addEventListener('resize', keepInside);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', keepInside);
    };
  }, []);

  const startMoving = (e: PointerEvent<HTMLDivElement>) => {
    const element = card.current;
    const parent = element?.offsetParent;
    if (e.button !== 0 || !element || !parent || (e.target as Element).closest('button')) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, offset };
    const rect = element.getBoundingClientRect();
    const bounds = parent.getBoundingClientRect();
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    const move = (event: globalThis.PointerEvent) =>
      setOffset({
        x: clamp(
          start.offset.x + event.clientX - start.x,
          start.offset.x + bounds.left - rect.left,
          start.offset.x + bounds.right - rect.right
        ),
        y: clamp(
          start.offset.y + event.clientY - start.y,
          start.offset.y + bounds.top - rect.top,
          start.offset.y + bounds.bottom - rect.bottom
        )
      });
    const stop = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', stop);
      stopMoving.current = undefined;
      setIsMoving(false);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    stopMoving.current = stop;
    setIsMoving(true);
  };

  const undo = () => {
    if (isClosed) setIsClosed(false);
    else setVertices(current => current.slice(0, -1));
    setLocations([]);
    setError('');
  };

  const clear = () => {
    if (step === 'boundary') {
      setVertices([]);
      setIsClosed(false);
    }
    setLocations([]);
    setError('');
  };

  const removeLocation = (index: number) => {
    setLocations(current => current.filter((_point, pointIndex) => pointIndex !== index));
    setError('');
  };

  const goTo = (index: number) => {
    setStep(steps[index]);
    setError('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canContinue) return;
    if (!isLastStep) {
      goTo(stepIndex + 1);
      return;
    }
    if (!locations.length || isSaving) return;
    setIsSaving(true);
    onSave({
      identifier: site?.identifier ?? '',
      name: name.trim(),
      typeId,
      geometry,
      locations: locations.map((coordinates): GeoJSON.Point => ({ type: 'Point', coordinates })),
      ...(geometry === 'polygon'
        ? { boundary: toPolygon(vertices) }
        : { boundary: getPointSiteBoundary(locations[0], POINT_SITE_RADIUS_M), radius: POINT_SITE_RADIUS_M })
    }).catch(() => setIsSaving(false));
  };

  const hint =
    step === 'boundary'
      ? isClosed
        ? t('campaignPlanning.siteBoundaryDone')
        : t('campaignPlanning.siteBoundaryHint', { name: areaName, tolerance: SITE_SNAP_TOLERANCE_PX })
      : geometry === 'polygon'
      ? t('campaignPlanning.siteLocationInBoundaryHint')
      : t('campaignPlanning.siteLocationHint', { name: areaName });

  const title = site ? t('campaignPlanning.editSite', { name: site.name }) : t('campaignPlanning.addSite');

  return (
    <form
      ref={card}
      className={styles.card}
      style={{ transform: `translate(calc(-50% + ${offset.x}px), ${offset.y}px)` }}
      onSubmit={submit}
      aria-label={title}
    >
      <div
        className={isMoving ? `${styles.header} ${styles.moving}` : styles.header}
        title={t('campaignPlanning.dragToMove')}
        onPointerDown={startMoving}
      >
        <div>
          <div className={styles.title}>{title}</div>
          <div className={styles.subtitle}>{t('campaignPlanning.catchment', { name: areaName })}</div>
        </div>
        <button
          type="button"
          id="campaign-planning-site-wizard-close"
          className={styles.close}
          aria-label={t('buttons.cancel')}
          onClick={onClose}
        >
          <BsX />
        </button>
      </div>

      <ol className={styles.stepper}>
        {steps.map((item, index) => (
          <li
            key={item}
            className={[styles.stepItem, index === stepIndex && styles.stepActive, index < stepIndex && styles.stepDone]
              .filter(Boolean)
              .join(' ')}
          >
            <span className={styles.stepNumber}>{index < stepIndex ? <BsCheckLg /> : index + 1}</span>
            {t(`campaignPlanning.siteStep.${item}`)}
          </li>
        ))}
      </ol>

      {step === 'details' ? (
        <>
          <label className={styles.label} htmlFor="campaign-planning-site-name">
            {t('campaignPlanning.siteName')}
          </label>
          <input
            id="campaign-planning-site-name"
            className={styles.control}
            value={name}
            autoFocus
            onChange={e => setName(e.target.value)}
          />
          <label className={styles.label} htmlFor="campaign-planning-site-type">
            {t('campaignPlanning.siteType')}
          </label>
          <select
            id="campaign-planning-site-type"
            className={styles.control}
            value={typeId}
            onChange={e => setTypeId(e.target.value)}
          >
            <option value="" disabled>
              {t('campaignPlanning.selectSiteType')}
            </option>
            {types.map(type => {
              const isFull = !!typeIds && !typeIds.includes(type.id);
              return (
                <option key={type.id} value={type.id} disabled={isFull}>
                  {isFull ? t('campaignPlanning.siteTypeFull', { label: type.label }) : type.label}
                </option>
              );
            })}
          </select>
        </>
      ) : (
        <>
          <div className={styles.hint}>{catchment ? hint : t('campaignPlanning.siteNoCatchment')}</div>
          {step === 'boundary' && (
            <div className={styles.tools}>
              <span>{t('campaignPlanning.siteCorners', { count: vertices.length })}</span>
              <button
                type="button"
                id="campaign-planning-site-finish"
                className={styles.tool}
                disabled={!canFinish}
                onClick={finish}
              >
                <BsCheckLg /> {t('campaignPlanning.finishShape')}
              </button>
              <button
                type="button"
                id="campaign-planning-site-undo"
                className={styles.tool}
                disabled={!vertices.length}
                onClick={undo}
              >
                <BsArrowCounterclockwise /> {t('campaignPlanning.undo')}
              </button>
              <button
                type="button"
                id="campaign-planning-site-clear"
                className={styles.tool}
                disabled={!vertices.length}
                onClick={clear}
              >
                {t('campaignPlanning.clear')}
              </button>
            </div>
          )}
          {step === 'location' && !!locations.length && (
            <>
              <div className={styles.tools}>
                <span>
                  {allowsManyPoints
                    ? t('campaignPlanning.sitePoints', { count: locations.length })
                    : t('campaignPlanning.sitePlaced')}
                </span>
                <button
                  type="button"
                  id="campaign-planning-site-clear-location"
                  className={styles.tool}
                  onClick={clear}
                >
                  {t('campaignPlanning.clear')}
                </button>
              </div>
              {allowsManyPoints && (
                <ol className={styles.points}>
                  {locations.map((point, index) => (
                    <li key={`${point[0]}-${point[1]}`} className={styles.point}>
                      <span className={styles.pointName}>{t('campaignPlanning.sitePoint', { number: index + 1 })}</span>
                      <span className={styles.pointCoords}>
                        {point[1].toFixed(5)}, {point[0].toFixed(5)}
                      </span>
                      <button
                        type="button"
                        id={`campaign-planning-site-remove-point-${index + 1}`}
                        className={styles.pointRemove}
                        title={t('campaignPlanning.removeSitePoint', { number: index + 1 })}
                        aria-label={t('campaignPlanning.removeSitePoint', { number: index + 1 })}
                        onClick={() => removeLocation(index)}
                      >
                        <BsX />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          id="campaign-planning-site-back"
          className={styles.secondary}
          onClick={() => (stepIndex ? goTo(stepIndex - 1) : onClose())}
        >
          {stepIndex ? t('campaignPlanning.back') : t('buttons.cancel')}
        </button>
        <button
          type="submit"
          id="campaign-planning-site-next"
          className={styles.primary}
          disabled={!canContinue || isSaving}
        >
          {isLastStep ? t('buttons.save') : t('campaignPlanning.next')}
        </button>
      </div>
    </form>
  );
};

export default SiteWizard;
