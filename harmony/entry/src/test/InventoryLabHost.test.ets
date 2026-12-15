import { describe, it, expect } from '@ohos/hypium';
import { LabItem, labTotals, labScenarios } from '../main/ets/domain/InventoryLab';
import { ImpactGraph, ImpactStateKey } from '../main/ets/domain/Entities';

export default function inventoryLabHostTest() {
  describe('inventoryLabHost', () => {
    it('monthlyChargesUseTheOriginalAnchor', 0, () => {
      const sub = new LabItem('c1', 'sub', { 'date': '2028-01-31', 'cycle': '每月', 'amount': '9.99', 'currency': 'CNY' });
      expect(sub.dates('2028-02-01', '2028-03-31').join(',')).assertEqual('2028-02-29,2028-03-31');
      const usd = new LabItem('c1', 'sub', { 'date': '2028-01-31', 'cycle': '每月', 'amount': '3', 'currency': 'USD' });
      const extra = new LabItem('c1', 'sub', { 'date': '2028-01-31', 'cycle': '每月', 'amount': '0.01', 'currency': 'CNY' });
      const totals = labTotals([sub, usd, extra], '2028-02');
      expect(totals.get('c1/CNY')).assertEqual('10.00');
      expect(totals.get('c1/USD')).assertEqual('3.00');
    });
    it('archiveAfterDeadlineAndExcludeRemovedItems', 0, () => {
      const item = new LabItem('phone', 'sim', { 'expires': '2028-02-29', 'auto': '是' });
      expect(item.archived('2028-02-29')).assertFalse();
      expect(item.archived('2028-03-01')).assertTrue();
      const sub = new LabItem('c1', 'sub', { 'date': '2028-01-31', 'cycle': '每周', 'amount': '1', 'currency': 'USD' });
      expect(sub.dates('2028-02-01', '2028-02-07')[0]).assertEqual('2028-02-07');
      sub.trash = true;
      expect(labTotals([sub], '2028-02').size).assertEqual(0);
    });
    it('restoreOneKeyAtATime', 0, () => {
      const reports = labScenarios(new ImpactGraph(), [new ImpactStateKey('a'), new ImpactStateKey('b')]);
      expect(reports.length).assertEqual(3);
      expect(reports[0].unavailable.length).assertEqual(2);
      expect(reports[1].unavailable[0].nodeId).assertEqual('b');
    });
  });
}
