import { create } from 'zustand';
import { createDefaultBlock, createInitialBuilderDocument } from '@/lib/builder/defaults';
import type {
  BuilderBlock,
  BuilderBlockStyle,
  BuilderBlockType,
  BuilderDocument,
  BuilderPageSeo,
  BuilderTheme,
} from '@/lib/builder/types';

export type BuilderDevice = 'desktop' | 'tablet' | 'mobile';
export type BuilderSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const MAX_HISTORY = 40;

interface BuilderStoreState {
  projectId: string | null;
  document: BuilderDocument;
  activePageId: string;
  selectedBlockId: string | null;
  device: BuilderDevice;
  past: BuilderDocument[];
  future: BuilderDocument[];
  isDirty: boolean;
  saveStatus: BuilderSaveStatus;

  initDocument: (projectId: string, projectName: string, savedDoc?: BuilderDocument | null) => void;
  setDevice: (device: BuilderDevice) => void;
  selectBlock: (blockId: string | null) => void;
  addBlock: (type: BuilderBlockType, index?: number) => void;
  reorderBlocks: (fromIndex: number, toIndex: number) => void;
  updateBlockProps: (blockId: string, patch: Record<string, unknown>) => void;
  updateBlockStyle: (blockId: string, patch: Partial<BuilderBlockStyle>) => void;
  replaceBlock: (blockId: string, replacement: BuilderBlock) => void;
  duplicateBlock: (blockId: string) => void;
  deleteBlock: (blockId: string) => void;

  selectPage: (pageId: string) => void;
  addPage: (name: string, path: string) => void;
  updatePageMeta: (pageId: string, patch: { name?: string; path?: string }) => void;
  updatePageSeo: (pageId: string, patch: Partial<BuilderPageSeo>) => void;
  deletePage: (pageId: string) => void;

  updateTheme: (patch: Partial<BuilderTheme>) => void;
  undo: () => void;
  redo: () => void;
  setSaveStatus: (status: BuilderSaveStatus) => void;
  markSaved: () => void;
}

function pushHistory(past: BuilderDocument[], current: BuilderDocument): BuilderDocument[] {
  const next = [...past, current];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

function withActivePage(
  doc: BuilderDocument,
  activePageId: string,
  updater: (blocks: BuilderBlock[]) => BuilderBlock[],
): BuilderDocument {
  return {
    ...doc,
    pages: doc.pages.map((page) =>
      page.id === activePageId ? { ...page, blocks: updater(page.blocks) } : page,
    ),
  };
}

export const useBuilderStore = create<BuilderStoreState>((set) => ({
  projectId: null,
  document: createInitialBuilderDocument('CloudNest Site'),
  activePageId: 'page_home',
  selectedBlockId: null,
  device: 'desktop',
  past: [],
  future: [],
  isDirty: false,
  saveStatus: 'idle',

  initDocument: (projectId, projectName, savedDoc) => {
    const doc = savedDoc ?? createInitialBuilderDocument(projectName);
    const firstPage = doc.pages[0];
    set({
      projectId,
      document: doc,
      activePageId: firstPage?.id ?? 'page_home',
      selectedBlockId: firstPage?.blocks[0]?.id ?? null,
      past: [],
      future: [],
      isDirty: false,
      saveStatus: savedDoc ? 'saved' : 'idle',
    });
  },

  setDevice: (device) => set({ device }),
  selectBlock: (selectedBlockId) => set({ selectedBlockId }),

  addBlock: (type, index) =>
    set((state) => {
      const newBlock = createDefaultBlock(type);
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) => {
        if (typeof index === 'number' && index >= 0 && index <= blocks.length) {
          const copy = [...blocks];
          copy.splice(index, 0, newBlock);
          return copy;
        }
        return [...blocks, newBlock];
      });
      return {
        document: nextDoc,
        selectedBlockId: newBlock.id,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  reorderBlocks: (fromIndex, toIndex) =>
    set((state) => {
      if (fromIndex === toIndex) return state;
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= blocks.length ||
          toIndex >= blocks.length
        ) {
          return blocks;
        }
        const copy = [...blocks];
        const [moved] = copy.splice(fromIndex, 1);
        if (!moved) return blocks;
        copy.splice(toIndex, 0, moved);
        return copy;
      });
      return {
        document: nextDoc,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  updateBlockProps: (blockId, patch) =>
    set((state) => {
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) =>
        blocks.map((block) =>
          block.id === blockId ? { ...block, props: { ...block.props, ...patch } } : block,
        ),
      );
      return {
        document: nextDoc,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  updateBlockStyle: (blockId, patch) =>
    set((state) => {
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) =>
        blocks.map((block) =>
          block.id === blockId ? { ...block, style: { ...block.style, ...patch } } : block,
        ),
      );
      return {
        document: nextDoc,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  replaceBlock: (blockId, replacement) =>
    set((state) => {
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) =>
        blocks.map((block) => (block.id === blockId ? { ...replacement, id: blockId } : block)),
      );
      return {
        document: nextDoc,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  duplicateBlock: (blockId) =>
    set((state) => {
      let createdId: string | null = null;
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) => {
        const idx = blocks.findIndex((b) => b.id === blockId);
        if (idx === -1) return blocks;
        const original = blocks[idx]!;
        createdId = `blk_${Math.random().toString(36).slice(2, 10)}`;
        const clone: BuilderBlock = {
          ...original,
          id: createdId,
          props: structuredClone(original.props),
          style: { ...original.style },
        };
        const copy = [...blocks];
        copy.splice(idx + 1, 0, clone);
        return copy;
      });
      return {
        document: nextDoc,
        selectedBlockId: createdId ?? state.selectedBlockId,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  deleteBlock: (blockId) =>
    set((state) => {
      const nextDoc = withActivePage(state.document, state.activePageId, (blocks) =>
        blocks.filter((b) => b.id !== blockId),
      );
      return {
        document: nextDoc,
        selectedBlockId: state.selectedBlockId === blockId ? null : state.selectedBlockId,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  selectPage: (pageId) =>
    set((state) => {
      const page = state.document.pages.find((p) => p.id === pageId);
      return {
        activePageId: pageId,
        selectedBlockId: page?.blocks[0]?.id ?? null,
      };
    }),

  addPage: (name, path) =>
    set((state) => {
      const id = `page_${Math.random().toString(36).slice(2, 10)}`;
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const newPage = {
        id,
        name: name.trim() || 'New Page',
        path: normalizedPath.toLowerCase().replace(/[^a-z0-9-/]/g, '') || '/page',
        seo: {
          title: name.trim() || 'New Page',
          description: '',
          ogImageUrl: '',
        },
        blocks: [
          createDefaultBlock('navbar'),
          createDefaultBlock('section'),
          createDefaultBlock('footer'),
        ],
      };
      return {
        document: { ...state.document, pages: [...state.document.pages, newPage] },
        activePageId: id,
        selectedBlockId: newPage.blocks[0]?.id ?? null,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  updatePageMeta: (pageId, patch) =>
    set((state) => ({
      document: {
        ...state.document,
        pages: state.document.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                name: patch.name ?? p.name,
                path: patch.path ?? p.path,
              }
            : p,
        ),
      },
      past: pushHistory(state.past, state.document),
      future: [],
      isDirty: true,
    })),

  updatePageSeo: (pageId, patch) =>
    set((state) => ({
      document: {
        ...state.document,
        pages: state.document.pages.map((p) =>
          p.id === pageId ? { ...p, seo: { ...p.seo, ...patch } } : p,
        ),
      },
      past: pushHistory(state.past, state.document),
      future: [],
      isDirty: true,
    })),

  deletePage: (pageId) =>
    set((state) => {
      if (state.document.pages.length <= 1) return state;
      const remaining = state.document.pages.filter((p) => p.id !== pageId);
      const nextActive = state.activePageId === pageId ? remaining[0]!.id : state.activePageId;
      return {
        document: { ...state.document, pages: remaining },
        activePageId: nextActive,
        selectedBlockId: null,
        past: pushHistory(state.past, state.document),
        future: [],
        isDirty: true,
      };
    }),

  updateTheme: (patch) =>
    set((state) => ({
      document: {
        ...state.document,
        theme: { ...state.document.theme, ...patch },
      },
      past: pushHistory(state.past, state.document),
      future: [],
      isDirty: true,
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      return {
        document: previous,
        past: state.past.slice(0, -1),
        future: [state.document, ...state.future],
        isDirty: true,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0]!;
      return {
        document: next,
        past: [...state.past, state.document],
        future: state.future.slice(1),
        isDirty: true,
      };
    }),

  setSaveStatus: (saveStatus) => set({ saveStatus }),
  markSaved: () => set({ isDirty: false, saveStatus: 'saved' }),
}));
