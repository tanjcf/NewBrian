export const PPT_THEME_PREVIEWS = [
  {
    id: "magazine",
    name: "电子杂志",
    mood: "暖纸、衬线标题、一种锚点色",
    accent: "8C4A2F",
    ink: "1C1410",
    surface: "F7F1E8",
    fontTitle: "SimSun"
  },
  {
    id: "swiss",
    name: "瑞士网格",
    mood: "无衬线、发丝网格、单一高饱和锚点色",
    accent: "002FA7",
    ink: "111111",
    surface: "F4F4F4",
    fontTitle: "Microsoft YaHei"
  },
  {
    id: "workplace",
    name: "职场汇报",
    mood: "清晰层级、留白、一种强调色",
    accent: "1D4ED8",
    ink: "0F172A",
    surface: "F8FAFC",
    fontTitle: "Microsoft YaHei"
  }
] as const;

export type PresentationThemeId = (typeof PPT_THEME_PREVIEWS)[number]["id"];

export function isPresentationThemeId(value: unknown): value is PresentationThemeId {
  return PPT_THEME_PREVIEWS.some((item) => item.id === value);
}
