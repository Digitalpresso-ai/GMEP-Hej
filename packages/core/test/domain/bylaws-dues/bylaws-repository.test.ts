import { defineBylawsRepositoryContract } from '../../support/bylaws-dues/contracts';
import { createInMemoryDependencies } from '../../support/dependencies';

defineBylawsRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
