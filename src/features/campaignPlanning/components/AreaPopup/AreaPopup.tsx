import { useTranslation } from 'react-i18next';
import { BsGeoAltFill, BsX } from 'react-icons/bs';
import { CAMPAIGN_PLANNING_ASSIGN_TO_TEAM } from '../../../../constants';
import { useAuthorization } from '../../../../hooks/useAuthorization';
import { LocationFeature, LocationTeam, SimulationDataset, Team } from '../../providers/types';
import { getDatasetColor } from '../../utils/datasets';
import { getPopulationTotal } from '../../utils/population';
import styles from './AreaPopup.module.css';
import PopupTeams from './PopupTeams';

interface Props {
  location: LocationFeature;
  assignedTeams: LocationTeam[];
  datasets: SimulationDataset[];
  isAssigned: boolean;
  teams: Team[];
  isSavingTeam: boolean;
  onToggleTeam: (team: Team, isAssigned: boolean) => void;
  onClose: () => void;
}

const AreaPopup = ({
  location,
  assignedTeams,
  datasets,
  isAssigned,
  teams,
  isSavingTeam,
  onToggleTeam,
  onClose
}: Props) => {
  const { t } = useTranslation();
  const canAssignTeam = useAuthorization([CAMPAIGN_PLANNING_ASSIGN_TO_TEAM]);
  const { name, geographicLevel, childrenNumber, metadata, population } = location.properties;
  const populationTotal = getPopulationTotal(population)?.toLocaleString();

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <BsGeoAltFill className={styles.pin} />
        <div className={styles.titles}>
          <div className={styles.name}>{name}</div>
          <div className={styles.level}>{geographicLevel}</div>
        </div>
        <button
          type="button"
          id="campaign-planning-area-popup-close"
          className={styles.close}
          aria-label={t('campaignPlanning.closeAreaInfo')}
          onClick={onClose}
        >
          <BsX />
        </button>
      </div>

      {populationTotal && !!childrenNumber && (
        <div className={styles.population}>
          <div>
            <div className={styles.label}>{t('campaignPlanning.population')}</div>
            <div className={styles.populationValue}>{populationTotal}</div>
          </div>
          <div>
            <div className={styles.label}>{t('campaignPlanning.childAreas')}</div>
            <div className={styles.populationValue}>{childrenNumber}</div>
          </div>
        </div>
      )}

      {datasets.map((dataset, index) => {
        const value = metadata?.find(item => item.datasetId === dataset.identifier)?.value;
        return (
          <div key={dataset.identifier} className={styles.row}>
            <span className={styles.swatch} style={{ background: getDatasetColor(dataset, index) }} />
            <span className={styles.rowLabel}>{dataset.name}</span>
            <span className={styles.rowValue}>
              {typeof value === 'number' ? Math.round(value * 1000) / 1000 : t('campaignPlanning.notAvailable')}
            </span>
          </div>
        );
      })}

      <PopupTeams
        teams={teams}
        assignedTeams={assignedTeams}
        canAssign={isAssigned && canAssignTeam}
        isSaving={isSavingTeam}
        onToggleTeam={onToggleTeam}
      />
    </div>
  );
};

export default AreaPopup;
