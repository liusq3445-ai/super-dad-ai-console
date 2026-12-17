function currentRole() {
  try {
    return localStorage.getItem('sdc_role') || 'admin'
  } catch {
    return 'admin'
  }
}

export async function api(path, { method = 'GET', body, role } = {}) {
  let res
  try {
    res = await fetch(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Role': role || currentRole(),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    const err = new Error('无法连接后端服务，请确认 API 服务已启动（端口 8787）')
    err.status = 0
    throw err
  }
  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || `请求失败（HTTP ${res.status}）`)
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}
