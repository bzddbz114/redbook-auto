# Redbook 生成器（本地测试）

输入提示词，生成小红书图文内容（标题/正文/标签）与竖版海报 PNG，并在本地网页中预览。

## 开始

```bash
npm install
npm run web
```

打开：`http://localhost:3000/`

## 大模型配置（可选）

默认会使用本地模板生成；配置 Key 后会调用对应模型生成更自然的文案。

### Qwen（DashScope 兼容 OpenAI 接口）

```powershell
$env:DASHSCOPE_API_KEY="你的key"
$env:DASHSCOPE_MODEL="qwen3.6-plus"
npm run web
```

可选：`DASHSCOPE_BASE_URL`（默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`）

### OpenAI（可选）

```powershell
$env:OPENAI_API_KEY="你的key"
$env:OPENAI_MODEL="gpt-4.1-mini"
npm run web
```

可选：`OPENAI_BASE_URL`（默认 `https://api.openai.com`）

## 说明

- 本项目的网页仅用于本地测试生成效果，不会连接或发布到小红书账号。
- 生成结果会写入 `out-web/<id>/`（已被 .gitignore 忽略）。

