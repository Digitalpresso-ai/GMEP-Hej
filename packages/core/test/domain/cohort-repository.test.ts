import { InMemoryCohortRepository } from '../support/in-memory-repositories';
import { defineCohortRepositoryContract } from '../support/repository-contracts';

defineCohortRepositoryContract('인메모리', () => new InMemoryCohortRepository());
