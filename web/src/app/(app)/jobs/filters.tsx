'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

interface Props {
  defaultQ: string;
  defaultCity: string;
  defaultSource: 'all' | 'boss' | 'manual';
  cities: { city: string; count: number }[];
}

export function JobsFilters({ defaultQ, defaultCity, defaultSource, cities }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(defaultQ);
  const [city, setCity] = useState(defaultCity);
  const [source, setSource] = useState(defaultSource);

  function apply(next: { q?: string; city?: string; source?: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const setOrDelete = (key: string, val?: string) => {
      if (val && val !== 'all') params.set(key, val);
      else params.delete(key);
    };
    setOrDelete('q', next.q ?? q);
    setOrDelete('city', next.city ?? city);
    setOrDelete('source', next.source ?? source);
    params.delete('page');
    params.delete('tab');
    startTransition(() => router.push(`/jobs?${params.toString()}`));
  }

  return (
    <form
      className="mt-6 grid gap-3 md:grid-cols-[1fr_180px_140px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        apply({});
      }}
    >
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜索岗位 / 公司 / JD 关键词"
      />
      <Select
        value={city}
        onChange={(e) => {
          setCity(e.target.value);
          apply({ city: e.target.value });
        }}
      >
        <option value="">全部城市</option>
        {cities.map((c) => (
          <option key={c.city} value={c.city}>
            {c.city}（{c.count}）
          </option>
        ))}
      </Select>
      <Select
        value={source}
        onChange={(e) => {
          const v = e.target.value as 'all' | 'boss' | 'manual';
          setSource(v);
          apply({ source: v });
        }}
      >
        <option value="all">全部来源</option>
        <option value="boss">BOSS 抓取</option>
        <option value="manual">手动粘贴</option>
      </Select>
      <Button type="submit" loading={pending}>
        {pending ? <Spinner /> : '搜索'}
      </Button>
    </form>
  );
}
