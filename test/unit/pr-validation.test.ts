import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import matter from 'gray-matter';

const modulePath = '../../scripts/pr-validation/markdown.mjs';
const { hasActivationExample, linkDestinations, templateVariables } = await import(modulePath) as {
  hasActivationExample(metadata: unknown, body: string): boolean;
  linkDestinations(body: string): string[];
  templateVariables(body: string): string[];
};

interface Tester {
  loadExistingElements(): Promise<void>;
  test_COLLECTION_INTEGRATION_uniqueIdUnique(file: {path: string; metadata: unknown}): Promise<{passed: boolean}>;
}

const testerPath = '../../scripts/pr-validation/integration-tester.mjs';
const { IntegrationTester } = await import(testerPath) as {
  IntegrationTester: { new (): Tester; prototype: Tester };
};

describe('Dollhouse activation examples', () => {
  const skill = { format_version: 'v2', type: 'skill', name: 'research' };
  const ensemble = {
    format_version: 'v2', type: 'ensemble', name: 'studio',
    elements: [{ element_type: 'skill', element_name: 'research' }]
  };

  it('recognizes a quoted request to activate the documented element', () => {
    expect(hasActivationExample(skill, 'Ask “Activate the research Dollhouse skill” to begin.')).toBe(true);
  });

  it('recognizes an activation prompt in a list of requests', () => {
    expect(hasActivationExample(ensemble, '- `Activate the studio Dollhouse ensemble`')).toBe(true);
  });

  it('recognizes instructions for a declared member by name and type', () => {
    const prompt = 'Immediately read or activate the `research` Dollhouse skill directly.';
    expect(hasActivationExample(ensemble, prompt)).toBe(true);
    expect(hasActivationExample({ ...ensemble, elements: [] }, prompt)).toBe(false);
  });

  it.each([
    'Activate the research Dollhouse persona.',
    'Activate the research-notes Dollhouse skill.',
    'Do not activate the research Dollhouse skill.',
    'Activate the skill.',
    'This ensemble includes the research Dollhouse skill.'
  ])('rejects a mismatched or missing command: %s', body => {
    expect(hasActivationExample(ensemble, body)).toBe(false);
  });

  it('does not infer examples for other formats or missing metadata', () => {
    const prompt = 'Activate the research Dollhouse skill.';
    expect(hasActivationExample({ ...skill, format_version: 'v1' }, prompt)).toBe(false);
    expect(hasActivationExample(null, prompt)).toBe(false);
  });
});

describe('Collection PR checks', () => {
  it('extracts link destinations independently of parentheses in labels', () => {
    expect(linkDestinations('[guide (v2)](./guide.md) [anchors](#start)')).toEqual(['./guide.md', '#start']);
    expect(linkDestinations('[empty]() [unclosed](')).toEqual([]);
  });

  it('keeps single and double braces on complete template variables', () => {
    expect(templateVariables('{first} {{second}} {} {unfinished')).toEqual(['{first}', '{{second}}']);
  });

  it('defers the collection scan until needed and shares it across concurrent and later checks', async () => {
    const load = jest.spyOn(IntegrationTester.prototype, 'loadExistingElements').mockResolvedValue(undefined);
    const tester = new IntegrationTester();
    expect(load).not.toHaveBeenCalled();

    const check = () => tester.test_COLLECTION_INTEGRATION_uniqueIdUnique({
      path: 'new.md', metadata: { unique_id: 'new' }
    });
    await Promise.all([check(), check()]);
    await check();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('waits for existing IDs and distinguishes the original path from a copy', async () => {
    const tester = new IntegrationTester();
    const path = 'library/skills/research-to-elements.md';
    const { data: metadata } = matter(readFileSync(path, 'utf8'));
    const check = (file: string) => tester.test_COLLECTION_INTEGRATION_uniqueIdUnique({ path: file, metadata });
    expect((await check('copy.md')).passed).toBe(false);
    expect((await check(path)).passed).toBe(true);
  });
});
