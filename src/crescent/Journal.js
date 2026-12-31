import { MARINE_SPECIES as SPECIES, VISITORS } from './FishSimulation.js';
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
      button.onclick = () => { this.tab = button.dataset.journalTab; this.render(); this.dialog.scrollTop=0; };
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
    if (this.tab === 'harbor') {
      this.actions.harbor(content);
    } else if (this.tab === 'treasure') {
      this.actions.treasure(content);
    } else if (this.tab === 'island') {
      this.actions.island(content);
    } else if (this.tab === 'home') {
      this.actions.home(content);
    } else if (this.tab === 'fishing') {
      this.actions.fishing(content);
    } else if (this.tab === 'launch') {
      this.actions.launch(content);
    } else if (this.tab === 'records') {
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
      const collected=VISITORS.filter(a=>d.best[a.id]?.score>=50).length;
      content.append(make('h3','equipment-heading',`远洋访客 · ${collected} / ${VISITORS.length}`),
        make('p','',this.observations.hasSkin('lagoon')?'已解锁「深湾来客」，前往板面与航线装备。':
          d.started?'访客轮流游入海湾。追踪可立即定位，收板下潜拍齐两位，解锁「深湾来客」。':'先到栈桥观察站领取相机，追踪标记会在领到相机后出现。'));
      for(const animal of VISITORS){
        const species=SPECIES.indexOf(animal),score=d.best[animal.id]?.score??0;
        const button=make('button','voyage-choice');
        const text=make('span','',animal.name+' · '+animal.area);
        text.append(make('small','',`潜深约 ${Math.round(animal.depth)} 米 · ${score>=50?'已收录 '+score+' 分':'清晰度 50 分收录'}`));
        const tracking=this.actions.tracked()===species;
        button.append(text,make('b','',tracking?'取消追踪':'追踪'));
        button.dataset.visitor=animal.id;
        button.onclick=()=>this.actions.track(tracking?null:species);
        content.append(button);
      }
      this.harborLink(content);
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
          this.observations.removePhoto(photo.id); this.actions.refreshExhibit(); this.render();
        };
        const mounted = d.exhibit === photo.id;
        const mount = make('button','mount-photo',mounted ? '已在观察站展出 · 取下' : '在观察站展出');
        mount.setAttribute('aria-pressed',String(mounted));
        mount.onclick=()=>{ this.observations.mountPhoto(mounted ? null : photo.id); this.actions.refreshExhibit(); this.render(); };
        tools.append(download, remove); caption.append(text, tools); figure.append(enlarge, caption, mount); grid.append(figure);
      }
      content.append(grid);
    } else {
      this.harborLink(content);
      content.append(make('h3', 'equipment-heading', '冲浪板面'));
      const skins = make('div', 'board-skins');
      for (const skin of BOARD_SKINS) {
        const unlocked = this.observations.hasSkin(skin.id);
        const button = make('button', 'skin-choice');
        button.disabled = !unlocked; button.title = unlocked ? skin.name : skin.goal || '完成海湾观察后开放';
        button.setAttribute('aria-pressed', String(d.skin === skin.id));
        const sample = make('span', 'board-sample'); sample.style.setProperty('--board-stripe', `#${skin.color.toString(16).padStart(6, '0')}`);
        button.append(sample, make('strong', '', skin.name), make('small', '', unlocked ? d.skin === skin.id ? '已装备' : '可装备' : skin.goal || '完成海湾观察'));
        button.onclick = () => { this.actions.skin(skin.id); this.render(); }; skins.append(button);
      }
      content.append(skins, make('h3', 'equipment-heading', '冲浪挑战'));
      const routes = make('div', 'route-list');
      for (const [title, practice, route, locked] of [
        ['自由式 · 90 秒特技', false, 'freestyle', false],
        ['月牙环线 · 计时', false, 'classic', false],
        ['月牙环线 · 自由练习', true, 'classic', false],
        ['暮色返航 · 进阶挑战', false, 'return', !d.completed],
      ]) {
        const button = make('button', 'route-button');
        button.disabled = locked; const icon = make('i'); icon.dataset.icon = 'flag';
        button.append(icon, make('span', '', title), make('small', '', locked ? '待开放' :
          route==='freestyle'&&d.freestyle?`最佳 ${d.freestyle} 分`:'出发'));
        button.onclick = () => { if (this.dialog.open) this.actions.race({ practice, route }); }; routes.append(button);
      }
      content.append(routes);
      content.append(make('p','','自由式：左右交替刻浪，时速达到 18 km/h 后按 J 或点 ↑ 腾空。按住左或右转板，落水时对齐 180° 或 360°。5 秒内接招，最高 4 倍。单局 1000 分解锁「暮紫旋风」。'));
    }
    hydrateIcons();
  }
  harborLink(content) {
    const link=make('button','harbor-link');
    const icon=make('i');icon.dataset.icon='compass';
    link.append(icon,make('strong','','海湾值守'),make('span','','修灯 · 快送 · 刻浪 · 夜归'));
    link.onclick=()=>this.dialog.querySelector('[data-journal-tab=harbor]').click();
    content.append(link);
  }
}
