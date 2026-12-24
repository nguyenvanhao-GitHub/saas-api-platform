import { takeContractProblems } from './contract-check';

/** Every suite also checks that the answers it gets are the ones the OpenAPI document promises. */
afterEach(() => {
  const problems = takeContractProblems();
  if (problems.length > 0)
    throw new Error(`Answers differ from the OpenAPI document:\n${problems.join('\n')}`);
});
