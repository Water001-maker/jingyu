# 鲸语后台巡检

仅操作本任务关联的鲸语私密站点。通过 Sites 的 get_site 获取当前版本和服务访问。核实当前站点仍为私有、已发布且有服务访问凭证。凭证不可写入文件、命令行参数或日志。用运行时内存或隐藏标准输入传递给 HTTPS 客户端。禁止跟随重定向。

向该站点 current_live_url 的 /api/tide 发一次空 POST，请求头为 X-Jingyu-Tide 值 1 和 OAI-Sites-Authorization 值 Bearer 加服务凭证。不要传递 Cookie 或 Origin。随后用同一授权 GET /api/tide，确认返回的 at 等于或晚于本次写入值。count 为 0 也是成功。只报告错误，不处理或读取任何鲸鱼资料、密钥、信件或帖子。失败或超时先查 GET 的时间戳，避免重复发送，下一次巡检自动接续。不要部署或更改设置。
