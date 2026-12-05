'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileCode2,
  Folder,
  FolderInput,
  FolderOpen,
  Image as ImageIcon,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { isImageFilePath, isTextFilePath } from '@/lib/files/validation';
import type { FileDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface TreeFolderNode {
  kind: 'folder';
  name: string;
  fullPath: string;
  children: TreeNode[];
}

interface TreeFileNode {
  kind: 'file';
  name: string;
  file: FileDoc;
}

type TreeNode = TreeFolderNode | TreeFileNode;

function buildTree(files: FileDoc[]): TreeNode[] {
  const root: TreeFolderNode = { kind: 'folder', name: '', fullPath: '', children: [] };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i]!;
      const isLeaf = i === parts.length - 1;

      if (isLeaf) {
        current.children.push({ kind: 'file', name: part, file });
      } else {
        const folderPath = parts.slice(0, i + 1).join('/');
        let existing = current.children.find(
          (child): child is TreeFolderNode => child.kind === 'folder' && child.name === part,
        );
        if (!existing) {
          existing = { kind: 'folder', name: part, fullPath: folderPath, children: [] };
          current.children.push(existing);
        }
        current = existing;
      }
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) =>
        node.kind === 'folder' ? { ...node, children: sortNodes(node.children) } : node,
      );

  return sortNodes(root.children);
}

interface FileTreeProps {
  projectId: string;
  files: FileDoc[];
  activeFileId: string | null;
  onSelectFile: (file: FileDoc) => void;
  onRenameFile: (file: FileDoc) => void;
  onMoveFile: (file: FileDoc) => void;
  onDeleteFile: (file: FileDoc) => void;
}

export function FileTree({
  projectId,
  files,
  activeFileId,
  onSelectFile,
  onRenameFile,
  onMoveFile,
  onDeleteFile,
}: FileTreeProps) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folderPath]: !prev[folderPath] }));
  };

  const renderNodes = (nodes: TreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'folder') {
        const isExpanded = !collapsedFolders[node.fullPath];
        return (
          <div key={node.fullPath}>
            <button
              type="button"
              onClick={() => toggleFolder(node.fullPath)}
              style={{ paddingLeft: `${depth * 14 + 10}px` }}
              className="flex w-full items-center gap-2 rounded-xl py-1.5 pr-2 text-left text-xs font-medium text-foreground/90 transition-colors hover:bg-secondary/60"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )}
              {isExpanded ? (
                <FolderOpen className="h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />
              ) : (
                <Folder className="h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {isExpanded ? renderNodes(node.children, depth + 1) : null}
          </div>
        );
      }

      const { file } = node;
      const isSelected = activeFileId === file.id;
      const Icon = isImageFilePath(file.path)
        ? ImageIcon
        : isTextFilePath(file.path)
          ? FileCode2
          : File;

      return (
        <div
          key={file.id}
          style={{ paddingLeft: `${depth * 14 + 26}px` }}
          className={cn(
            'group flex items-center justify-between gap-1.5 rounded-[10px] py-1 pr-1.5 text-xs transition-colors',
            isSelected
              ? 'bg-[#E5142B]/15 text-foreground ring-1 ring-[#E5142B]/40'
              : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground',
          )}
        >
          <button
            type="button"
            onClick={() => onSelectFile(file)}
            className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
          >
            <Icon className="h-3.5 w-3.5 shrink-0 text-[#E5142B]" aria-hidden="true" />
            <span className="truncate font-medium">{node.name}</span>
          </button>

          <span className="hidden shrink-0 font-mono text-[10px] text-muted-foreground sm:inline">
            {formatBytes(file.sizeBytes)}
          </span>

          <Dropdown>
            <DropdownTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 rounded-lg opacity-70 group-hover:opacity-100"
                aria-label={`Actions for ${file.path}`}
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownItem onSelect={() => onRenameFile(file)}>
                <Pencil className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                Rename
              </DropdownItem>
              <DropdownItem onSelect={() => onMoveFile(file)}>
                <FolderInput className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                Move
              </DropdownItem>
              <DropdownItem asChild>
                <a href={`/api/projects/${projectId}/files/${file.id}?download=1`}>
                  <Download className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Download
                </a>
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem
                onSelect={() => onDeleteFile(file)}
                className="text-[#E5142B] focus:text-[#C20F23]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      );
    });

  return <div className="space-y-0.5">{renderNodes(tree)}</div>;
}
