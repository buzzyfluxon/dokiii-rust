import React from 'react';
import { usePopover } from '../App';
import { IconSearch } from '../components/Icons';
import { SPOTLIGHT_ID } from '../components/SpotlightSearch';

/** Dock button. The real search UI is the centered Spotlight overlay. */
export default function FileSearchWidget() {
  const { activePopover, openPopover, closePopover } = usePopover();
  const open = activePopover === SPOTLIGHT_ID;

  return (
    <div
      className="search-widget-btn"
      title="Search"
      onClick={(e) => {
        e.stopPropagation();
        if (open) closePopover();
        else openPopover(SPOTLIGHT_ID);
      }}
    >
      <IconSearch size={17} />
    </div>
  );
}
