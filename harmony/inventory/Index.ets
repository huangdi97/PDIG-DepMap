import { LabItem, labTotals, labScenarios } from '../domain/InventoryLab';
import { Dependency, ImpactGraph, ImpactStateKey } from '../domain/Entities';
import { Relation } from '../generated/CanonicalEnums';
import { util } from '@kit.ArkTS';

interface FormSpec {
  id: string;
  title: string;
  fields: string[];
  scope: string;
}
interface Preset {
  name: string;
  group: string;
  glyph: string;
}
interface Catalog {
  forms: FormSpec[];
  fields: Record<string, string>;
  options: Record<string, string[]>;
  presets: Preset[];
}

@Entry
@Component
struct InventoryLab {
  @State catalog: Catalog = { forms: [], fields: {}, options: {}, presets: [] };
  @State page: string = '资料';
  @State active: number = 0;
  @State owner: string = '';
  @State values: Record<string, string> = {};
  @State rows: LabItem[] = [];
  @State month: string = new Date().toISOString().slice(0, 7);
  @State status: string = '';
  @State sources: string[] = [];
  @State service: string = '';
  @State edges: Dependency[] = [];
  @State selected: string[] = [];
  @State query: string = '';

  aboutToAppear(): void {
    try {
      const data = getContext(this).resourceManager.getRawFileContentSync('inventory.json');
      this.catalog = JSON.parse(new util.TextDecoder().decodeToString(data)) as Catalog;
      this.choose(0);
    } catch {
      this.status = '预设读取失败';
    }
  }

  choose(index: number): void {
    this.active = index;
    this.status = '';
    let values: Record<string, string> = {};
    for (const field of this.catalog.forms[index].fields) {
      if (this.catalog.options[field]) values[field] = this.catalog.options[field][0];
      if (field === 'date') values[field] = new Date().toISOString().slice(0, 10);
      if (field === 'cycle') values[field] = '每月';
    }
    this.values = values;
  }

  setField(raw: string, value: string): void {
    const copy: Record<string, string> = JSON.parse(JSON.stringify(this.values)) as Record<string, string>;
    copy[raw.replace('?', '')] = value.trim();
    this.values = copy;
  }

  save(): void {
    const form = this.catalog.forms[this.active];
    if (!this.owner.trim() || form.fields.some((k: string) => !k.endsWith('?') && !this.values[k])) {
      this.status = '请补齐必填项';
      return;
    }
    if (/(\d[ -]*){11,}|密码|激活码|lpa:|iccid|验证码/i.test(this.owner + JSON.stringify(this.values))) {
      this.status = '请仅填写测试昵称';
      return;
    }
    for (const field of ['expires','date','next','trial','end']) {
      const day = this.values[field];
      if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day)) {
        this.status = '请输入有效日期 YYYY-MM-DD';
        return;
      }
    }
    for (const field of ['cost','amount','balance']) {
      if (this.values[field] && !/^\d{1,9}(\.\d{1,2})?$/.test(this.values[field])) {
        this.status = '请输入有效金额';
        return;
      }
    }
    if ((this.values['auto'] === '是' && !this.values['expires']) ||
      (this.values['trial'] && this.values['trial'] > this.values['date']) ||
      (this.values['end'] && this.values['end'] < this.values['date'])) {
      this.status = '请检查期限';
      return;
    }
    const today = new Date().toISOString().slice(0,10);
    const item = new LabItem(this.owner.trim(),form.id,this.values);
    if (form.id === 'sim' && this.values['slot'] && (!this.values['device'] || (!item.archived(today) &&
        this.rows.some((r: LabItem) => !r.trash && r.type === 'sim' && !r.archived(today) &&
          r.values['slot'] === this.values['slot'] && r.values['device'] === this.values['device'])))) {
      this.status = '请检查设备昵称与槽位占用情况';
      return;
    }
    this.rows = this.rows.concat([item]);
    this.choose(this.active);
    this.status = '已添加测试资料';
  }

  project(): string {
    try {
      const lines: string[] = [];
      labTotals(this.rows,this.month).forEach((sum: string, key: string) => lines.push(key + '  ' + sum));
      if (!lines.length) lines.push('当月无订阅');
      const events: string[] = [];
      const start = new Date(this.month + '-01T00:00:00Z');
      const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).toISOString().slice(0,10);
      for (const row of this.rows) {
        if (row.trash) continue;
        const v = row.values;
        const currency = v['currency'] ?? '';
        const amount = v['amount'] ?? '';
        const title = row.owner + ' · ' + (v['name'] ?? '');
        for (const due of row.dates(this.month + '-01',end)) {
          events.push(due + '  预计扣费 · ' + title + ' ' + currency + ' ' + amount);
        }
        for (const k of ['trial','expires','next']) {
          if (v[k] && v[k].startsWith(this.month + '-')) {
            events.push(v[k] + '  ' + this.catalog.fields[k] + ' · ' + title);
          }
        }
        if (v['date'] && v['date'].startsWith(this.month + '-') && row.type !== 'sub') {
          const detail = row.type === 'keep' ? '已保号' :
            row.type === 'topup' ? '充值 ' + currency + ' ' + amount :
            '月租 ' + currency + ' ' + v['cost'] + ' · 余额 ' + v['balance'];
          events.push(v['date'] + '  ' + detail + ' · ' + title);
        }
      }
      return lines.join('\n') + '\n\n时间线\n' + (events.sort().join('\n') || '本月暂无日程');
    } catch {
      return '请核对月份和金额';
    }
  }

  check(item: string, source: boolean): void {
    const items = source ? this.sources : this.selected;
    const updated = items.includes(item) ? items.filter((v: string) => v !== item) : items.concat([item]);
    if (source) this.sources = updated;
    else this.selected = updated;
  }

  cards(): string[] {
    const ids: string[] = [];
    this.rows.forEach((row: LabItem) => {
      if (!row.trash && row.type === 'sub' && !ids.includes(row.owner)) ids.push(row.owner);
    });
    return ids;
  }

  bind(): void {
    if (!this.service.trim() || /\d{11,}/.test(this.service)) return;
    this.sources.forEach((name: string) => {
      const edge = new Dependency();
      edge.from = '卡 · ' + name;
      edge.to = '服务 · ' + this.service.trim();
      edge.id = JSON.stringify([edge.from, edge.to]);
      edge.relation = Relation.MERCHANT_AGREEMENT;
      if (!this.edges.some((e: Dependency) => e.id === edge.id)) this.edges = this.edges.concat([edge]);
    });
    this.sources = [];
  }

  analyze(): string {
    const graph = new ImpactGraph();
    graph.dependencies = this.edges;
    const keys = this.selected.map((name: string) => new ImpactStateKey('卡 · ' + name));
    return labScenarios(graph,keys).map((report,index: number) =>
      (index === 0 ? '同时停用' : '仅恢复 ' + this.selected[index-1]) + '\n' +
      (report.targets.map((result) => result.nodeName + ' · ' + result.reasonText).join('\n') || '未列出其他影响')
    ).join('\n\n');
  }

  @Builder
  field(raw: string) {
    Text(this.catalog.fields[raw.replace('?', '')] + (raw.endsWith('?') ? '（可选）' : ''))
    if (this.catalog.options[raw]) {
      Scroll() {
        Row({ space: 6 }) {
          ForEach(this.catalog.options[raw], (option: string) => {
            Button(option).backgroundColor(this.values[raw] === option ? '#166459' : '#516477')
              .onClick(() => this.setField(raw,option))
          })
        }
      }.scrollable(ScrollDirection.Horizontal)
    } else {
      TextInput({ text: this.values[raw.replace('?', '')] ?? '', placeholder: '日期用 YYYY-MM-DD' })
        .maxLength(48).onChange((v: string) => this.setField(raw,v))
    }
  }

  build() {
    Scroll() {
      Column({ space: 12 }) {
        Text('号卡实验室').fontSize(25).fontWeight(FontWeight.Bold)
        Text('仅使用虚构资料。测试内容保留在内存中，结束进程即清空。').fontSize(14)
        Row({ space: 6 }) {
          ForEach(['资料','费用','模拟','回收站'], (page: string) => {
            Button(page).backgroundColor(this.page === page ? '#166459' : '#516477')
              .onClick(() => { this.page = page; this.status = ''; })
          })
        }
        Text(this.status)
        if (this.catalog.forms.length > 0 && this.page === '资料') {
          Scroll() {
            Row({ space: 6 }) {
              ForEach(this.catalog.forms, (form: FormSpec,index: number) => {
                Button(form.title).backgroundColor(index === this.active ? '#166459' : '#516477')
                  .onClick(() => this.choose(index))
              })
            }
          }.scrollable(ScrollDirection.Horizontal)
          TextInput({ text: this.owner, placeholder: '所属号码、卡或服务的测试昵称' })
            .maxLength(40).onChange((v: string) => { this.owner = v; })
          TextInput({ text: this.query, placeholder: '搜索应用、银行或运营商预设' })
            .onChange((v: string) => { this.query = v; })
          if (this.query.length > 0) {
            ForEach(this.catalog.presets.filter((p: Preset) => p.name.includes(this.query)).slice(0,8), (p: Preset) => {
              Button(p.glyph + ' · ' + p.name).onClick(() => {
                if (p.group === '银行') this.owner = p.name;
                else if (this.catalog.forms[this.active].fields.includes(p.group === '运营商' ? 'carrier' : 'name')) {
                  this.setField(p.group === '运营商' ? 'carrier' : 'name',p.name);
                } else this.owner = p.name;
                this.query = '';
              })
            })
          }
          ForEach(this.catalog.forms[this.active].fields,(field: string) => {
            this.field(field)
          },(field: string) => this.active.toString() + field)
          Button('确认添加').onClick(() => this.save())
        }
        if (this.page === '费用') {
          TextInput({ text: this.month, placeholder: 'YYYY-MM' }).onChange((v: string) => { this.month = v; })
          Text('预计订阅 · 按卡和原币').fontSize(20)
          Text(this.project())
        } else if (this.page === '模拟') {
          Text('从已登记订阅的卡中逐项选择，确认卡与服务的扣款关系。强度保留未知。')
          TextInput({ text: this.service, placeholder: '测试服务昵称' }).onChange((v: string) => { this.service = v; })
          ForEach(this.cards(),(name: string) => {
            Button((this.sources.includes(name) ? '✓ ' : '') + name).onClick(() => this.check(name,true))
          })
          Button('确认勾选的绑定').onClick(() => this.bind())
          ForEach(this.edges,(edge: Dependency) => {
            Text(edge.from + ' → ' + edge.to)
          })
          Text('选择要同时停用的卡')
          ForEach(this.cards(),(name: string) => {
            Button((this.selected.includes(name) ? '✓ ' : '') + name).onClick(() => this.check(name,false))
          })
          if (this.selected.length) { Text(this.analyze()) }
        } else {
          ForEach(this.rows,(row: LabItem,index: number) => {
            if (row.trash === (this.page === '回收站')) {
              Text(row.owner + (row.archived(new Date().toISOString().slice(0,10)) ? ' · 已归档' : ''))
              Text(Object.values(row.values).join(' · '))
              Button(row.trash ? '恢复' : '移除').onClick(() => {
                if (row.trash && row.type === 'sim' && row.values['slot'] && !row.archived(new Date().toISOString().slice(0,10)) &&
                  this.rows.some((other: LabItem) => !other.trash && other.type === 'sim' &&
                    !other.archived(new Date().toISOString().slice(0,10)) && other.values['slot'] === row.values['slot'] &&
                    other.values['device'] === row.values['device'])) {
                  this.status = '该槽位已被使用，无法恢复';
                  return;
                }
                this.rows[index].trash = !row.trash;
                this.rows = this.rows.slice();
                this.selected = [];
                this.sources = [];
              })
            }
          }, (row: LabItem, index: number) => index.toString() + this.page + row.trash.toString())
        }
      }.width('100%').padding(20)
    }.height('100%').width('100%')
  }
}
