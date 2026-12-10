/**
 * Accessible [Upload] / [Go live] mode tab switcher.
 * Main exports: AppTab, TabsController, createTabs.
 * Implements PROJECT.md Section 5 (Tabs).
 */

export type AppTab = 'upload' | 'live';

export interface TabsController {
  readonly element: HTMLElement;
  setActiveTab: (tab: AppTab) => void;
  getActiveTab: () => AppTab;
  destroy: () => void;
}

/** Creates an accessible ARIA tablist switching between Upload and Go live modes. */
export function createTabs(onChange: (tab: AppTab) => void): TabsController {
  const tablist = document.createElement('div');
  tablist.className = 'mode-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Input source mode');

  const uploadBtn = document.createElement('button');
  uploadBtn.type = 'button';
  uploadBtn.className = 'mode-tab is-active';
  uploadBtn.setAttribute('role', 'tab');
  uploadBtn.setAttribute('aria-selected', 'true');
  uploadBtn.dataset.tab = 'upload';
  uploadBtn.textContent = 'Upload';

  const liveBtn = document.createElement('button');
  liveBtn.type = 'button';
  liveBtn.className = 'mode-tab';
  liveBtn.setAttribute('role', 'tab');
  liveBtn.setAttribute('aria-selected', 'false');
  liveBtn.dataset.tab = 'live';
  liveBtn.textContent = 'Go live';

  tablist.append(uploadBtn, liveBtn);

  let activeTab: AppTab = 'upload';

  function syncUi(tab: AppTab): void {
    activeTab = tab;
    const isUpload = tab === 'upload';
    uploadBtn.classList.toggle('is-active', isUpload);
    uploadBtn.setAttribute('aria-selected', isUpload ? 'true' : 'false');
    liveBtn.classList.toggle('is-active', !isUpload);
    liveBtn.setAttribute('aria-selected', !isUpload ? 'true' : 'false');
  }

  function setActiveTab(tab: AppTab): void {
    if (tab === activeTab) return;
    syncUi(tab);
    onChange(tab);
  }

  const onUploadClick = (): void => setActiveTab('upload');
  const onLiveClick = (): void => setActiveTab('live');
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setActiveTab(activeTab === 'upload' ? 'live' : 'upload');
      if (activeTab === 'upload') {
        uploadBtn.focus();
      } else {
        liveBtn.focus();
      }
    }
  };

  uploadBtn.addEventListener('click', onUploadClick);
  liveBtn.addEventListener('click', onLiveClick);
  tablist.addEventListener('keydown', onKeyDown);

  return {
    element: tablist,
    setActiveTab,
    getActiveTab: () => activeTab,
    destroy: () => {
      uploadBtn.removeEventListener('click', onUploadClick);
      liveBtn.removeEventListener('click', onLiveClick);
      tablist.removeEventListener('keydown', onKeyDown);
    },
  };
}
