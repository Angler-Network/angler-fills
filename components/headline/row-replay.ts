/** What a trade row needs to offer "Replay this headline now": which rows can, whether now is a bad time, and the action. */
export type RowReplay = {
  /** News ids of the headlines a replay can use: the ones the rule matched and the guard can run on. */
  ids: ReadonlySet<string>;
  /** A trigger is being checked or waits for the wallet. */
  disabled: boolean;
  onReplay: (newsId: string) => void;
};
