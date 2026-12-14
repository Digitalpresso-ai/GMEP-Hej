import { createInMemoryDependencies } from '../../support/dependencies';
import { defineActivityPhotoRepositoryContract } from '../../support/photos/contracts';

defineActivityPhotoRepositoryContract('인메모리', (seed) => createInMemoryDependencies(seed));
