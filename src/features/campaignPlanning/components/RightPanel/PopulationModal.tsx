import { useTranslation } from 'react-i18next';
import { LocationFeature } from '../../providers/types';
import { getAgeSexBands } from '../../utils/population';
import DeckModal from '../DeckModal';
import modal from '../DeckModal/DeckModal.module.css';

interface Props {
  population?: LocationFeature['properties']['population'];
  onClose: () => void;
}

const PopulationModal = ({ population, onClose }: Props) => {
  const { t } = useTranslation();

  return (
    <DeckModal title={t('campaignPlanning.ageSexBands')} onClose={onClose}>
      {getAgeSexBands(population, {
        female15To49: t('campaignPlanning.female15To49'),
        male15To49: t('campaignPlanning.male15To49')
      }).map(band => (
        <div key={band.label} className={modal.row}>
          <span className={modal.rowLabel}>{band.label}</span>
          <span className={modal.rowValue}>{band.count.toLocaleString()}</span>
        </div>
      ))}
    </DeckModal>
  );
};

export default PopulationModal;
