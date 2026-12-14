import { defineDuesRepositoryContract } from '../../support/bylaws-dues/contracts';
import { createInMemoryDependencies } from '../../support/dependencies';

defineDuesRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
