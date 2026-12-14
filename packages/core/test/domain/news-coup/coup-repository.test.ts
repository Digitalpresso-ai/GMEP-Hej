import { createInMemoryDependencies } from '../../support/dependencies';
import { defineCoupInterestRepositoryContract, defineCoupRepositoryContract } from '../../support/news-coup/contracts';

defineCoupRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
defineCoupInterestRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
