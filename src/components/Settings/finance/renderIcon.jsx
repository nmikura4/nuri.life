import { Tag } from 'lucide-react';
import { ICON_OPTIONS } from '../icons';

/** Значок категории по имени из ICON_OPTIONS; неизвестное имя — Tag. */
export const renderIcon = (iconName) => {
  const IconComp = ICON_OPTIONS.find(i => i.name === iconName)?.icon || Tag;
  return <IconComp size={18} />;
};
