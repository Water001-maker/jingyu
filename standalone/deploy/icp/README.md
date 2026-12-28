# 杭州站备案监控

本目录只用于 deepocean.fun 的本次上线。脚本在 ECS 上运行，不依赖站主电脑、浏览器会话或长期密钥。服务器上不保存订单资料或完整接口响应。

## 状态来源

- [工信部短信核验](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/sms-check)需要本人在收到短信后 24 小时内完成。核验通知由工信部和阿里云发到手机。中间进度和退回原因请查阿里云备案订单。
- [QuerySuccessIcpData](https://help.aliyun.com/zh/icp-filing/basic-icp-service/support/api-companyreg-2026-04-23-querysuccessicpdata)只提供已成功的备案。无法用它判定待短信、待报送或驳回。只有查到域名、站名“深井冰”和完整浙江网站备案号，且没有待复核风险，才允许使用发布流程。
- 实例角色只需要已备案信息查询权限。发布模式另需仅对本站的 `alidns:DescribeDomainRecords` 和 `alidns:AddDomainRecord`。将新增授权限制到本机出口地址，截止时间不晚于 2027-01-31 16:00 UTC。只在授权范围内配置。完成或取消后卸下本次临时策略，保留实例原有角色和权限。

## 运行和排错

Python 3.6 及以上，运行前在本目录执行 `python3 -B -m unittest discover`。生产文件为 root 专用目录 `/opt/deepocean/icp` 中的两个非测试 Python 脚本和 `/etc/systemd/system/` 中的同名服务及计时器。只在 root 可读的 `/etc/deepocean/icp.env` 中配置 `ECS_ROLE`、`PUBLIC_IP` 和 `ICP_MODE`。不填写 AccessKey 或登录凭证。

- `preflight` 只检查原站、Nginx 配置、内部 HTTPS 和匿名限制。
- `observe` 只查备案。必须实测接口返回正确并检查目标域名解析读取权限，才能启用经批准的发布模式。
- `publish` 先检查记录冲突，再切换本站配置。提交 DNS 前二次核对备案和解析，只允许新增根域名 A 记录。添加请求前写入 `add-attempt.json`，结果不明时禁止自动重试写入。

```sh
systemctl list-timers --all deepocean-icp.timer
cat /var/lib/deepocean-icp/status.json
journalctl -u deepocean-icp.service -n 10 --no-pager
```

计时器启用后每 15 分钟检查，重启后补跑。先确认最近的检查时间。`icp-access-denied` 表示权限异常。`awaiting-approval` 表示接口查询成功、尚无匹配结果。`dns-add-needs-review` 时先核对云解析记录，保留现场，不直接清除标记。`rollback-needs-review` 时先检查当前配置、服务和原站状态，暂停自动切换。

`active-local-checks-passed` 表示服务器已核对本机入口、云解析记录和本机解析。需另从公网检查 HTTPS、备案链接、站主登录、匿名访问限制和原站健康。`done` 文件阻止后续轮次重复发布。完成后用 `systemctl disable --now deepocean-icp.timer` 停止调度。计时器过期不会关闭已上线站点，也不负责证书续期。
