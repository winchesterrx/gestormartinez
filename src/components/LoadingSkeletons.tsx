"use client";

import React from "react";

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-48 rounded-2xl bg-slate-200/80" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-52 rounded-2xl bg-slate-200/75" />
        <div className="lg:col-span-5 h-52 rounded-2xl bg-slate-200/75" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-48 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
      <div className="h-28 rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="h-8 w-56 rounded-lg bg-slate-200/80" />
        <div className="flex gap-2">
          <div className="h-8 w-24 rounded-lg bg-slate-200/70" />
          <div className="h-8 w-28 rounded-lg bg-slate-200/70" />
        </div>
      </div>
      <div className="space-y-2 pt-2">
        <div className="h-9 rounded-lg bg-slate-200/90" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-11 rounded-lg bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse">
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-6 rounded bg-slate-200/80" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 28 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function CardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-36 rounded-2xl bg-slate-200/70" />
      ))}
    </div>
  );
}
