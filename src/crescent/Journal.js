import { SPECIES } from './FishSimulation.js';
import { BOARD_SKINS } from './Observations.js';
import { hydrateIcons } from './icons.js';

const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  node.className = className; node.textContent = text; return node;
};
const iconButton = (icon, label) => {
  const button = make('button', 'icon-button');
  button.title = label; button.setAttribute('aria-label', label);
  const glyph = make('i'); glyph.dataset.icon = icon; button.append(glyph); return button;
};

export class Journal {
  constructor(observations, actions) {
    this.observations = observations; this.actions = actions; this.tab = 'records';
    this.dialog = document.getElementById('journal');
    this.preview = document.getElementById('photo-preview');
    this.preview.onclick = () => this.preview.close();
    this.preview.onclose = () => this.preview.querySelector('img').removeAttribute('src');
    document.getElementById('journal-close').onclick = () => actions.close();
    this.dialog.addEventListener('cancel', e => { e.preventDefault(); actions.close(); });
    this.dialog.querySelectorAll('[data-journal-tab]').forEach(button => {
      button.onclick = () => { this.tab = button.dataset.journalTab; this.render(); };
      button.id = 'journal-tab-' + button.dataset.journalTab;
      button.setAttribute('aria-controls', 'journal-content');
      button.addEventListener('keydown', event => {
        const tabs = [...this.dialog.querySelectorAll('[data-journal-tab]')];
        let index = tabs.indexOf(button);
        if (event.key === 'ArrowRight') index = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') index = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') index = 0;
        else if (event.key === 'End') index = tabs.length - 1;
        else return;
        event.preventDefault(); this.tab = tabs[index].dataset.journalTab; this.render(); tabs[index].focus();
      });
    });
  }
  render() {
    const d = this.observations.data;
    document.getElementById('journal-stage').textContent = this.observations.objective.title;
    document.getElementById('journal-storage').hidden = !this.observations.storageWarning;
    document.getElementById('journal-storage').textContent = this.observations.newerSave
      ? '存档来自更新版本，本次进度仅在当前会话保留，不会覆盖原存档。'
      : '本地存储异常，部分记录或照片可能无法在关闭后保留。';
    this.dialog.querySelectorAll('[data-journal-tab]').forEach(button => {
      const active = this.tab === button.dataset.journalTab;
      button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    const content = document.getElementById('journal-content'); content.replaceChildren();
    content.setAttribute('role', 'tabpanel');
    content.setAttribute('aria-labelledby', 'journal-tab-' + this.tab);
    if (this.tab === 'records') {
      const summary = make('div', 'journal-summary');
      summary.append(make('h3', '', '追逐银色鱼群'), make('p', '', this.observations.objective.detail));
      content.append(summary);
      const descriptions = [
        '栈桥外侧的浅湾，背腹色差明显。',
        '浅湾东侧，留意背部的深色波纹。',
        '中湾水下，安静等待鱼群聚拢。',
      ];
      [2, 1, 0].forEach((species, index) => {
        const sp = SPECIES[species], best = d.best[sp.id];
        const row = make('div', 'species-row');
        const identity = make('div');
        identity.append(make('span', 'species-number', `0${index + 1}`),
          make('h3', '', sp.name), make('p', '', descriptions[index]));
        const status = make('div', 'record-status');
        const event = species === 0;
        const achieved = event ? d.vortex : best && best.score >= 50;
        status.append(make('strong', '', best ? `${best.score}` : '—'),
          make('span', '', achieved ? (event ? '银色旋涡已记录' : '观察已记录') : event ? '等待旋涡记录' : '尚未记录'));
        row.classList.toggle('recorded', !!achieved); row.append(identity, status); content.append(row);
      });
      const footer = make('div', 'journal-footer');
      footer.append(make('span', '', d.completed ? '观察站已收录，银潮板面与返航路线已开放。'
        : this.observations.hasAllRecords ? '三项记录齐全，返回栈桥观察站提交。' : '清晰度达到 50 分可收录观察记录。'));
      content.append(footer);
    } else if (this.tab === 'album') {
      const head = make('div', 'album-heading');
      head.append(make('h3', '', '海湾相册'), make('span', '', `${d.photos.length} / 12`));
      content.append(head);
      if (!d.photos.length) content.append(make('p', 'empty-state', '相册里还没有这片海的照片。'));
      const grid = make('div', 'photo-grid');
      for (const photo of d.photos) {
        const figure = make('figure', 'photo-item');
        const title = photo.vortex ? '银色旋涡' : SPECIES[photo.species]?.name || '海岸风景';
        const image = document.createElement('img'); image.src = photo.image; image.alt = title; image.loading = 'lazy';
        const enlarge = make('button', 'photo-enlarge');
        enlarge.title = '全屏查看照片'; enlarge.setAttribute('aria-label', `全屏查看：${title}`);
        enlarge.append(image);
        enlarge.onclick = () => {
          const full = this.preview.querySelector('img');
          full.src = photo.image; full.alt = title; this.preview.showModal();
        };
        const caption = make('figcaption');
        const text = make('div'); text.append(make('strong', '', title), make('small', '', photo.score ? `清晰度 ${photo.score}` : '自由摄影'));
        const tools = make('div', 'photo-tools');
        const download = iconButton('arrow-down', '下载照片');
        download.onclick = () => {
          const a = document.createElement('a'); a.href = photo.image; a.download = `crescent-tide-${photo.id}.jpg`; a.click();
        };
        const remove = iconButton('x', '删除照片');
        remove.onclick = () => {
          if (!window.confirm('删除这张照片？已获得的图鉴与任务记录会保留。')) return;
          this.observations.removePhoto(photo.id); this.render();
        };
        tools.append(download, remove); caption.append(text, tools); figure.append(enlarge, caption); grid.append(figure);
      }
      content.append(grid);
    } else {
      content.append(make('h3', 'equipment-heading', '冲浪板面'));
      const skins = make('div', 'board-skins');
      for (const skin of BOARD_SKINS) {
        const unlocked = skin.id === 'coral' || d.completed;
        const button = make('button', 'skin-choice');
        button.disabled = !unlocked; button.title = unlocked ? skin.name : '完成海湾观察后开放';
        button.setAttribute('aria-pressed', String(d.skin === skin.id));
        const sample = make('span', 'board-sample'); sample.style.setProperty('--board-stripe', `#${skin.color.toString(16).padStart(6, '0')}`);
        button.append(sample, make('strong', '', skin.name), make('small', '', unlocked ? d.skin === skin.id ? '已装备' : '可装备' : '观察奖励'));
        button.onclick = () => { this.actions.skin(skin.id); this.render(); }; skins.append(button);
      }
      content.append(skins, make('h3', 'equipment-heading', '浮标航线'));
      const routes = make('div', 'route-list');
      for (const [title, practice, route, locked] of [
        ['月牙环线 · 计时', false, 'classic', false],
        ['月牙环线 · 自由练习', true, 'classic', false],
        ['暮色返航 · 进阶挑战', false, 'return', !d.completed],
      ]) {
        const button = make('button', 'route-button');
        button.disabled = locked; const icon = make('i'); icon.dataset.icon = 'flag';
        button.append(icon, make('span', '', title), make('small', '', locked ? '待开放' : '出发'));
        button.onclick = () => { if (this.dialog.open) this.actions.race({ practice, route }); }; routes.append(button);
      }
      content.append(routes);
    }
    hydrateIcons();
  }
}
