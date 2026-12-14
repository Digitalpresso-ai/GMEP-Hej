import { createInMemoryDependencies } from '../../support/dependencies';
import { defineNewsRepositoryContract } from '../../support/news-coup/contracts';

defineNewsRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
