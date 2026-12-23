import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { getRoadDistance } from '../../api';
import { Site } from '../../providers/types';
import { formatDistance, getPolygonCenter, getSiteCenter } from '../../utils/sites';
import Field from './Field';
import styles from './RightPanel.module.css';

interface Props {
  site?: Site;
  catchment?: GeoJSON.Geometry;
}

const DistanceField = ({ site, catchment }: Props) => {
  const { t } = useTranslation();
  const [distance, setDistance] = useState<number>();
  const [isLoading, setIsLoading] = useState(false);
  const isMounted = useRef(true);

  useEffect(
    () => () => {
      isMounted.current = false;
    },
    []
  );

  const calculate = () => {
    const facility = catchment && getPolygonCenter(catchment);
    if (!site || !facility) return;
    setIsLoading(true);
    getRoadDistance(facility, getSiteCenter(site))
      .then(meters => {
        if (!isMounted.current) return;
        setDistance(meters);
        setIsLoading(false);
        if (meters === undefined) toast.error(t('campaignPlanning.noRoadRoute'));
      })
      .catch(() => {
        if (!isMounted.current) return;
        setIsLoading(false);
        toast.error(t('campaignPlanning.distanceFailed'));
      });
  };

  return (
    <Field
      label={t('campaignPlanning.distanceFromFacility')}
      className={styles.editField}
      value={
        distance === undefined ? (
          <button
            type="button"
            id="campaign-planning-calculate-distance"
            className={styles.calculateButton}
            title={site ? undefined : t('campaignPlanning.selectSiteForDistance')}
            disabled={!site || !catchment || isLoading}
            onClick={calculate}
          >
            {t(isLoading ? 'campaignPlanning.calculating' : 'campaignPlanning.calculate')}
          </button>
        ) : (
          formatDistance(distance)
        )
      }
    />
  );
};

export default DistanceField;
