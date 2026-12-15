import conformanceHostTest from './ConformanceHost.test';
import domainHostTest from './DomainHost.test';
import persistenceHostTest from './PersistenceHost.test';
import repositoryHostTest from './RepositoryHost.test';
import importPipelineHostTest from './ImportPipelineHost.test';
import coreJourneyHostTest from './CoreJourneyHost.test';
import identityAnchorProfileHostTest from './IdentityAnchorProfileHost.test';
import regionFactsHostTest from './RegionFactsHost.test';
import inventoryLabHostTest from './InventoryLabHost.test';
export default function testsuite() {
  inventoryLabHostTest();
  conformanceHostTest();
  domainHostTest();
  persistenceHostTest();
  repositoryHostTest();
  importPipelineHostTest();
  coreJourneyHostTest();
  identityAnchorProfileHostTest();
  regionFactsHostTest();
}
