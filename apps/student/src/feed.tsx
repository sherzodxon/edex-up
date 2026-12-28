/** Uzun ro'yxat (ikkala ilovada bir xil nusxa): pastga yaqinlashganda keyingi sahifa o'zi yuklanadi. */
import { useInfiniteQuery } from '@tanstack/react-query';
import { FlatList, View } from 'react-native';
import { uniqById, type Paginated } from '@edex/shared';
import { api } from './api';
import { Dots, Skeleton } from './loaders';
import { c } from './theme';
import { ErrorBox, s } from './ui';

/** `refetchMs` — faqat birinchi sahifa ochiq turganda yangilanib turadi (ko'p sahifani qayta-qayta so'ramaslik uchun) */
export function useFeed<T extends { id: string }, P extends Paginated<T> = Paginated<T>>(key: string[], path: string, refetchMs?: number) {
  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<P>(`${path}?page=${pageParam}`),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    refetchInterval: (query) => (refetchMs && query.state.data?.pages.length === 1 ? refetchMs : false),
  });
  return { ...q, first: q.data?.pages[0], items: uniqById<T>(q.data?.pages.flatMap((p) => p.items) ?? []) };
}

/** `feed` berilmasa (boshqa tab ochiq) faqat `header` ko'rinadi */
export function Feed<T extends { id: string }>({ feed, header, empty, renderItem }: {
  feed?: ReturnType<typeof useFeed<T>>;
  header?: React.ReactNode;
  empty: React.JSX.Element;
  renderItem: (item: T) => React.JSX.Element;
}) {
  return (
    <FlatList
      showsVerticalScrollIndicator={false}
      style={s.screen}
      contentContainerStyle={s.screenInner}
      keyboardShouldPersistTaps="handled"
      data={feed?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => renderItem(item)}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {header}
          <ErrorBox error={feed?.error} />
          {feed?.isLoading && <Skeleton />}
        </View>
      }
      ListEmptyComponent={feed?.data ? empty : undefined}
      ListFooterComponent={feed?.isFetchingNextPage ? <Dots color={c.brand600} style={{ alignSelf: 'center', paddingVertical: 12 }} /> : undefined}
      onEndReachedThreshold={0.6}
      onEndReached={() => {
        if (feed?.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
      }}
    />
  );
}
