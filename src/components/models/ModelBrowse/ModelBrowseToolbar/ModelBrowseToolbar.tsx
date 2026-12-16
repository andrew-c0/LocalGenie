import { Button, SearchBox, Spinner } from "@fluentui/react-components";
import type { ReactNode } from "react";
import { OptionDropdown } from "../../../ui/OptionDropdown/OptionDropdown";
import "./ModelBrowseToolbar.css";

/** The search box of a browse list. Without `onSearch` it filters as it is typed; with it, a Search button runs it. */
export interface BrowseSearch {
  value: string;
  placeholder: string;
  /** The accessible name of the search box. */
  label: string;
  onChange: (value: string) => void;
  onSearch?: () => void;
  /** A search is running: the Search button shows a spinner. */
  busy?: boolean;
}

/** The sort of a browse list: its options and the one in use. */
export interface BrowseSort<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

interface ModelBrowseToolbarProps<T extends string> {
  search?: BrowseSearch;
  sort: BrowseSort<T>;
  /** Buttons after the sort, such as Filters. */
  children?: ReactNode;
}

/** The toolbar of a model browse list: the search fills the row, the sort and any buttons keep their own width. */
export function ModelBrowseToolbar<T extends string>({
  search,
  sort,
  children,
}: ModelBrowseToolbarProps<T>) {
  return (
    <div className="model-browse-toolbar">
      {search && (
        <>
          <SearchBox
            className="model-browse-toolbar__search"
            placeholder={search.placeholder}
            aria-label={search.label}
            value={search.value}
            onChange={(_, data) => search.onChange(data.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") search.onSearch?.();
            }}
          />
          {search.onSearch && (
            <Button appearance="primary" onClick={search.onSearch}>
              {search.busy ? <Spinner size="tiny" /> : "Search"}
            </Button>
          )}
        </>
      )}
      <div className="model-browse-toolbar__sort">
        <OptionDropdown
          ariaLabel="Sort models"
          options={sort.options}
          value={sort.value}
          onChange={sort.onChange}
        />
      </div>
      {children}
    </div>
  );
}
