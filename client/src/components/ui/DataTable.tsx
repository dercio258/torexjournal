import React, { useMemo, useRef, useState } from 'react';
import {
    ColumnDef,
    OnChangeFn,
    SortingState,
    VisibilityState,
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from 'lucide-react';
import { TableRowsSkeleton } from './Skeleton';
import { cn } from '../../lib/cn';

export interface DataTableColumnMeta {
    headerClassName?: string;
    cellClassName?: string;
    label?: string;
}

export interface DataTableProps<TData> {
    data: TData[];
    columns: ColumnDef<TData, any>[];
    getRowId?: (originalRow: TData, index: number) => string;
    isLoading?: boolean;
    loadingSkeleton?: React.ReactNode;
    skeletonRows?: number;
    emptyState?: React.ReactNode;
    onRowClick?: (row: TData) => void;
    rowClassName?: (row: TData) => string;
    enableSorting?: boolean;
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    manualSorting?: boolean;
    enableColumnVisibility?: boolean;
    columnVisibilityLabel?: string;
    virtualize?: boolean;
    virtualizeThreshold?: number;
    estimateRowSize?: number;
    maxHeightClassName?: string;
    toolbarLeft?: React.ReactNode;
    toolbarRight?: React.ReactNode;
    headerClassName?: string;
    tableClassName?: string;
    containerClassName?: string;
}

export function DataTable<TData>({
    data,
    columns,
    getRowId,
    isLoading = false,
    loadingSkeleton,
    skeletonRows = 8,
    emptyState,
    onRowClick,
    rowClassName,
    enableSorting = true,
    sorting: controlledSorting,
    onSortingChange: controlledOnSortingChange,
    manualSorting = false,
    enableColumnVisibility = false,
    columnVisibilityLabel = 'Colunas',
    virtualize = false,
    virtualizeThreshold = 40,
    estimateRowSize = 48,
    maxHeightClassName = 'max-h-[640px]',
    toolbarLeft,
    toolbarRight,
    headerClassName,
    tableClassName,
    containerClassName,
}: DataTableProps<TData>) {
    const [internalSorting, setInternalSorting] = useState<SortingState>([]);
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
    const [columnsOpen, setColumnsOpen] = useState(false);

    const activeSorting = controlledSorting ?? internalSorting;
    const handleSortingChange: OnChangeFn<SortingState> =
        controlledOnSortingChange ?? setInternalSorting;

    const table = useReactTable({
        data,
        columns,
        getRowId,
        state: {
            sorting: activeSorting,
            columnVisibility,
        },
        onSortingChange: handleSortingChange,
        onColumnVisibilityChange: setColumnVisibility,
        enableSorting,
        manualSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    });

    const rows = table.getRowModel().rows;
    const visibleColumnCount = table.getVisibleLeafColumns().length || columns.length || 1;
    const shouldVirtualize = virtualize && !isLoading && rows.length >= virtualizeThreshold;

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const rowVirtualizer = useVirtualizer({
        count: shouldVirtualize ? rows.length : 0,
        getScrollElement: () => scrollContainerRef.current,
        estimateSize: () => estimateRowSize,
        overscan: 8,
    });

    const virtualItems = shouldVirtualize ? rowVirtualizer.getVirtualItems() : [];
    const paddingTop =
        shouldVirtualize && virtualItems.length > 0 ? virtualItems[0].start : 0;
    const paddingBottom =
        shouldVirtualize && virtualItems.length > 0
            ? rowVirtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end
            : 0;

    const toggleableColumns = useMemo(
        () => table.getAllLeafColumns().filter((col) => col.getCanHide()),
        [table, columns, columnVisibility],
    );

    const hasToolbar =
        Boolean(toolbarLeft) ||
        Boolean(toolbarRight) ||
        (enableColumnVisibility && toggleableColumns.length > 0);

    return (
        <div className={cn('w-full', containerClassName)}>
            {hasToolbar && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-line-subtle bg-surface-2/20">
                    <div className="flex flex-wrap items-center gap-2">{toolbarLeft}</div>
                    <div className="flex flex-wrap items-center gap-2">
                        {toolbarRight}
                        {enableColumnVisibility && toggleableColumns.length > 0 && (
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setColumnsOpen((o) => !o)}
                                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-medium text-fg-muted hover:text-fg hover:bg-surface-2 transition-colors cursor-pointer"
                                >
                                    <Columns3 className="h-3.5 w-3.5" />
                                    <span>{columnVisibilityLabel}</span>
                                </button>
                                {columnsOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-30"
                                            onClick={() => setColumnsOpen(false)}
                                            aria-hidden="true"
                                        />
                                        <div className="absolute right-0 mt-1.5 z-40 w-48 rounded-xl border border-line bg-surface p-2 shadow-xl text-xs">
                                            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                                                {columnVisibilityLabel}
                                            </div>
                                            <div className="max-h-60 overflow-y-auto space-y-0.5 mt-1">
                                                {toggleableColumns.map((col) => {
                                                    const meta = col.columnDef.meta as
                                                        | DataTableColumnMeta
                                                        | undefined;
                                                    const label =
                                                        meta?.label ||
                                                        (typeof col.columnDef.header === 'string'
                                                            ? col.columnDef.header
                                                            : col.id);
                                                    return (
                                                        <label
                                                            key={col.id}
                                                            className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-2/70 cursor-pointer text-fg"
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={col.getIsVisible()}
                                                                onChange={col.getToggleVisibilityHandler()}
                                                                className="rounded border-line accent-emerald-500"
                                                            />
                                                            <span className="truncate">{label}</span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div
                ref={scrollContainerRef}
                className={cn(
                    'overflow-x-auto',
                    shouldVirtualize && cn('overflow-y-auto', maxHeightClassName),
                )}
            >
                <table className={cn('w-full text-left border-collapse text-xs', tableClassName)}>
                    <thead
                        className={cn(
                            'border-b border-line-subtle bg-canvas-subtle text-[10px] font-semibold uppercase tracking-wider text-fg-subtle',
                            shouldVirtualize && 'sticky top-0 z-10',
                            headerClassName,
                        )}
                    >
                        {table.getHeaderGroups().map((headerGroup) => (
                            <tr key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    const meta = header.column.columnDef.meta as
                                        | DataTableColumnMeta
                                        | undefined;
                                    const canSort = header.column.getCanSort();
                                    const sorted = header.column.getIsSorted();
                                    return (
                                        <th
                                            key={header.id}
                                            className={cn(
                                                'px-3.5 py-2.5 whitespace-nowrap select-none',
                                                meta?.headerClassName,
                                            )}
                                        >
                                            {header.isPlaceholder ? null : canSort ? (
                                                <button
                                                    type="button"
                                                    onClick={header.column.getToggleSortingHandler()}
                                                    className={cn(
                                                        'inline-flex items-center gap-1 hover:text-fg transition-colors cursor-pointer',
                                                        sorted && 'text-fg',
                                                    )}
                                                >
                                                    {flexRender(
                                                        header.column.columnDef.header,
                                                        header.getContext(),
                                                    )}
                                                    {sorted === 'asc' ? (
                                                        <ArrowUp className="h-3 w-3 text-accent-fg shrink-0" />
                                                    ) : sorted === 'desc' ? (
                                                        <ArrowDown className="h-3 w-3 text-accent-fg shrink-0" />
                                                    ) : (
                                                        <ArrowUpDown className="h-3 w-3 opacity-45 shrink-0" />
                                                    )}
                                                </button>
                                            ) : (
                                                flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext(),
                                                )
                                            )}
                                        </th>
                                    );
                                })}
                            </tr>
                        ))}
                    </thead>

                    <tbody className="divide-y divide-line-subtle">
                        {isLoading ? (
                            loadingSkeleton ?? (
                                <TableRowsSkeleton columns={visibleColumnCount} rows={skeletonRows} />
                            )
                        ) : rows.length === 0 ? (
                            <tr>
                                <td colSpan={visibleColumnCount} className="p-8 text-center">
                                    {emptyState ?? (
                                        <span className="text-xs text-fg-muted">
                                            Nenhum registo encontrado.
                                        </span>
                                    )}
                                </td>
                            </tr>
                        ) : shouldVirtualize ? (
                            <>
                                {paddingTop > 0 && (
                                    <tr aria-hidden="true">
                                        <td
                                            colSpan={visibleColumnCount}
                                            style={{ height: `${paddingTop}px`, padding: 0 }}
                                        />
                                    </tr>
                                )}
                                {virtualItems.map((virtualRow) => {
                                    const row = rows[virtualRow.index];
                                    return (
                                        <tr
                                            key={row.id}
                                            data-index={virtualRow.index}
                                            onClick={() => onRowClick?.(row.original)}
                                            className={cn(
                                                'hover:bg-surface-2/45 transition-colors',
                                                onRowClick && 'cursor-pointer',
                                                rowClassName?.(row.original),
                                            )}
                                        >
                                            {row.getVisibleCells().map((cell) => {
                                                const meta = cell.column.columnDef.meta as
                                                    | DataTableColumnMeta
                                                    | undefined;
                                                return (
                                                    <td
                                                        key={cell.id}
                                                        className={cn(
                                                            'px-3.5 py-2.5',
                                                            meta?.cellClassName,
                                                        )}
                                                    >
                                                        {flexRender(
                                                            cell.column.columnDef.cell,
                                                            cell.getContext(),
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                                {paddingBottom > 0 && (
                                    <tr aria-hidden="true">
                                        <td
                                            colSpan={visibleColumnCount}
                                            style={{ height: `${paddingBottom}px`, padding: 0 }}
                                        />
                                    </tr>
                                )}
                            </>
                        ) : (
                            rows.map((row) => (
                                <tr
                                    key={row.id}
                                    onClick={() => onRowClick?.(row.original)}
                                    className={cn(
                                        'hover:bg-surface-2/45 transition-colors group',
                                        onRowClick && 'cursor-pointer',
                                        rowClassName?.(row.original),
                                    )}
                                >
                                    {row.getVisibleCells().map((cell) => {
                                        const meta = cell.column.columnDef.meta as
                                            | DataTableColumnMeta
                                            | undefined;
                                        return (
                                            <td
                                                key={cell.id}
                                                className={cn(
                                                    'px-3.5 py-2.5',
                                                    meta?.cellClassName,
                                                )}
                                            >
                                                {flexRender(
                                                    cell.column.columnDef.cell,
                                                    cell.getContext(),
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
