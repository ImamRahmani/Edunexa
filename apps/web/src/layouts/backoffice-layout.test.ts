import { describe, expect, it } from 'vitest';
import { getVisibleSidebarItems } from './backoffice-layout';

describe('Sidebar RBAC Isolation (BR-003 & AC-020)', () => {
  it('Admin melihat seluruh 9 menu termasuk Program & Mapel, Manajemen Murid, dan Manajemen Tentor', () => {
    const items = getVisibleSidebarItems('ADMIN');
    const paths = items.map((item) => item.to);
    const readyPaths = items.filter((item) => item.ready).map((item) => item.to);

    expect(items).toHaveLength(9);
    expect(paths).toContain('/catalog/programs');
    expect(paths).toContain('/users/students');
    expect(paths).toContain('/users/tentors');
    expect(readyPaths).toContain('/catalog/programs');
    expect(readyPaths).toContain('/catalog/topics');
    expect(readyPaths).toContain('/catalog/materials');
    expect(readyPaths).toContain('/questions');
    expect(readyPaths).toContain('/quiz-packages');
    expect(readyPaths).toContain('/live-classes');
  });

  it('Tentor tidak pernah melihat Program & Mapel, Manajemen Murid, maupun Manajemen Tentor', () => {
    const items = getVisibleSidebarItems('TENTOR');
    const paths = items.map((item) => item.to);
    const readyPaths = items.filter((item) => item.ready).map((item) => item.to);

    expect(paths).not.toContain('/catalog/programs');
    expect(paths).not.toContain('/users/students');
    expect(paths).not.toContain('/users/tentors');
    expect(paths).toEqual([
      '/',
      '/catalog/topics',
      '/catalog/materials',
      '/questions',
      '/quiz-packages',
      '/live-classes',
    ]);
    expect(readyPaths).toEqual([
      '/',
      '/catalog/topics',
      '/catalog/materials',
      '/questions',
      '/quiz-packages',
      '/live-classes',
    ]);
  });
});
