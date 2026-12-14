import { InMemoryMemberRepository } from '../support/in-memory-repositories';
import { defineMemberRepositoryContract } from '../support/repository-contracts';

defineMemberRepositoryContract('인메모리', () => new InMemoryMemberRepository());
