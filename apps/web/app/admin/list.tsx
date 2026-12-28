import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { TextInput } from '@gw2treasures/ui/components/Form/TextInput';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import Form from 'next/form';
import { type FC } from 'react';

export interface ListSearchProps {
  pathname: string,
  search: string,
  placeholder: string,
}

/** Search input of a list, submitted with enter */
export const ListSearch: FC<ListSearchProps> = ({ pathname, search, placeholder }) => (
  // the input grows to fill the flex container, so this limits its width
  <Form action={pathname} style={{ display: 'flex', width: 280 }}>
    {/* the input is uncontrolled, so the key is required to update it when navigating */}
    <TextInput key={search} type="search" name="search" placeholder={placeholder} defaultValue={search}/>
  </Form>
);

export interface PaginationProps {
  pathname: string,
  page: number,
  hasNext: boolean,
}

export const Pagination: FC<PaginationProps> = ({ pathname, page, hasNext }) => {
  if(page === 1 && !hasNext) {
    return null;
  }

  return (
    <nav aria-label="Pagination" style={{ marginTop: 16 }}>
      <FlexRow>
        {page > 1 && <LinkButton href={`${pathname}?page=${page - 1}`}>Previous</LinkButton>}
        <span>Page {page}</span>
        {hasNext && <LinkButton href={`${pathname}?page=${page + 1}`}>Next</LinkButton>}
      </FlexRow>
    </nav>
  );
};
