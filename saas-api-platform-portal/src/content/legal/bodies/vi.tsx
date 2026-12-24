import { config } from '@/lib/config';
import type { LegalBodies } from '../index';

function Contact() {
  return (
    <p>
      Hãy mở ticket hỗ trợ trong console
      {config.supportEmail ? (
        <>
          {' '}
          hoặc viết tới <a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>
        </>
      ) : null}
      .
    </p>
  );
}

function Terms() {
  return (
    <>
      <h2>1. Về điều khoản này</h2>
      <p>
        Điều khoản này áp dụng cho việc sử dụng SaaS API Platform: trang web này, console và API
        gateway. “Chúng tôi” là bên vận hành nền tảng; “bạn” là người sử dụng và tổ chức mà người đó
        đại diện. Tên pháp lý và địa chỉ của bên vận hành sẽ được bổ sung tại đây trước khi điều
        khoản có hiệu lực.
      </p>
      <h2>2. Tài khoản và tổ chức của bạn</h2>
      <ul>
        <li>Đăng ký bằng địa chỉ email của chính bạn và xác minh email khi được yêu cầu.</li>
        <li>
          Giữ kín mật khẩu, API key và secret ký. Bạn chịu trách nhiệm về những gì được thực hiện
          bằng chúng. Hãy thu hồi key ngay khi nghi người khác biết key đó.
        </li>
        <li>
          Mỗi tổ chức có một chủ sở hữu. Chủ sở hữu và quản trị viên mời thành viên, giao vai trò và
          quản lý API key, gói cước, webhook. Chủ sở hữu chịu trách nhiệm về những gì thành viên làm
          nhân danh tổ chức.
        </li>
      </ul>
      <h2>3. Nền tảng làm gì</h2>
      <p>
        Gateway chuyển lượt gọi API tới các backend bạn đăng ký. Trên đường đi, gateway kiểm tra API
        key và các giới hạn, có thể cache phản hồi và che dữ liệu cá nhân. Bạn vẫn chịu trách nhiệm
        về backend, nội dung của backend và quyền cung cấp backend đó.
      </p>
      <p>
        Tính năng che dữ liệu tìm địa chỉ email, số điện thoại, số thẻ và các trường có tên nhạy cảm
        đã biết. Tính năng này không nhận ra được mọi dữ liệu cá nhân, nên đừng coi đó là lớp bảo vệ
        duy nhất.
      </p>
      <h2>4. Những việc không được làm</h2>
      <ul>
        <li>Dùng nền tảng cho việc trái pháp luật hoặc xâm phạm quyền của người khác.</li>
        <li>Đăng ký backend mà bạn không có quyền sử dụng.</li>
        <li>
          Tấn công, dò quét hoặc làm quá tải nền tảng, hay các hệ thống khác thông qua nền tảng.
        </li>
        <li>Lách các giới hạn hoặc mạo danh người khác.</li>
      </ul>
      <h2>5. Giới hạn</h2>
      <p>
        Mỗi gói có số request mỗi phút tính chung cho cả tổ chức. Mỗi API key và mỗi API còn có giới
        hạn riêng. Body của request tối đa 10 MB. Gateway từ chối lượt gọi vượt giới hạn kèm mã lỗi;
        tài liệu giải thích từng mã.
      </p>
      <h2>6. Gói cước và giá</h2>
      <ul>
        <li>
          Mỗi tổ chức dùng một gói tại một thời điểm. Khi mua gói khác, gói hiện tại kết thúc ngay.
        </li>
        <li>
          Phí tháng được tính theo tỷ lệ thời gian bạn giữ gói trong tháng đó. Bạn có thể hủy gói
          trong console bất cứ lúc nào; gói kết thúc ngay khi hủy.
        </li>
        <li>
          Chỉ tính phí lượt gọi có phản hồi 2xx và được gửi trọn vẹn, kể cả phản hồi trả từ cache.
          Gói theo lượt và bậc thang gồm 1.000 lượt gọi mỗi tháng; gói cố định gồm mọi lượt gọi.
          Tháng tính theo giờ UTC.
        </li>
        <li>
          Khi chúng tôi thay đổi bảng giá, gói bạn đang dùng không đổi. Mã giảm giá có tác dụng với
          gói đã áp dụng mã, cho tới khi gói đó kết thúc.
        </li>
        <li>Giá tính bằng đô la Mỹ và chưa gồm VAT.</li>
      </ul>
      <h2>7. Hóa đơn và thanh toán</h2>
      <p>
        Hóa đơn được lập sau khi tháng kết thúc và cộng thêm VAT 10%. Hóa đơn ghi cả số tiền bằng
        đồng Việt Nam. Bạn chuyển khoản số tiền đó bằng mã VietQR trong console, khi tính năng thanh
        toán trực tuyến đã được bật. Các khoản chuyển không ghi hóa đơn, sai số tiền hoặc bị trùng
        sẽ do người kiểm tra.
      </p>
      <p>
        Nếu bạn cho rằng hóa đơn sai, hãy mở ticket hỗ trợ. Chúng tôi có thể hủy hóa đơn chưa thanh
        toán và sẽ nêu lý do.
      </p>
      <h2>8. Tạm ngừng</h2>
      <p>
        Chúng tôi có thể tạm ngừng tổ chức vi phạm điều khoản này, không thanh toán hóa đơn hoặc gây
        nguy hại cho nền tảng. Khi đó gateway từ chối mọi lượt gọi API của tổ chức. Thành viên vẫn
        đăng nhập, thanh toán và yêu cầu hỗ trợ được, và chủ sở hữu được thông báo lý do. Chúng tôi
        cũng có thể khóa tài khoản của một người dùng; người đó sẽ không đăng nhập được nữa.
      </p>
      <h2>9. Quyền truy cập của quản trị viên nền tảng</h2>
      <p>
        Quản trị viên nền tảng xem được tổ chức và thành viên, hóa đơn, thanh toán, ticket hỗ trợ và
        nhật ký hoạt động. Họ chỉ được dùng quyền này để hỗ trợ bạn, xử lý thanh toán, giữ an toàn
        cho nền tảng và thực hiện nghĩa vụ pháp lý. Họ không xem được mật khẩu và API key. Những
        thay đổi họ thực hiện được ghi vào nhật ký hoạt động.
      </p>
      <h2>10. Webhook</h2>
      <p>
        Chúng tôi thử gửi mỗi sự kiện tối đa 8 lần trong khoảng 21 giờ. Sự kiện có thể tới muộn, tới
        hai lần hoặc không đúng thứ tự. Hãy kiểm tra chữ ký trước khi dựa vào sự kiện.
      </p>
      <h2>11. Mức độ sẵn sàng</h2>
      <p>
        Chúng tôi không cam kết một mức sẵn sàng cụ thể. Trang trạng thái cho biết tình trạng hiện
        tại của nền tảng.
      </p>
      <h2>12. Ngừng sử dụng</h2>
      <p>
        Bạn có thể ngừng bất cứ lúc nào: hủy gói và thu hồi các API key. Để xóa tài khoản, hãy liên
        hệ với chúng tôi. Chính sách quyền riêng tư nêu những dữ liệu chúng tôi giữ lại.
      </p>
      <h2>13. Những điểm còn để ngỏ</h2>
      <p>
        Bước rà soát pháp lý sẽ quyết định về trách nhiệm bồi thường, cách thông báo khi điều khoản
        và giá thay đổi, luật áp dụng và nơi giải quyết tranh chấp.
      </p>
      <h2>14. Liên hệ</h2>
      <Contact />
    </>
  );
}

function Privacy() {
  return (
    <>
      <h2>1. Về chính sách này</h2>
      <p>
        Chính sách này áp dụng cho trang web này, console và API gateway của SaaS API Platform. Tên
        pháp lý và địa chỉ của bên vận hành sẽ được bổ sung tại đây trước khi chính sách có hiệu
        lực.
      </p>
      <p>
        Lượt gọi qua gateway có thể chứa dữ liệu cá nhân của khách hàng của bạn. Tổ chức của bạn
        quyết định gửi gì và để làm gì; chúng tôi chỉ xử lý để chuyển tiếp lượt gọi.
      </p>
      <h2>2. Chúng tôi lưu những gì</h2>
      <table>
        <thead>
          <tr>
            <th>Dữ liệu</th>
            <th>Để làm gì</th>
            <th>Trong bao lâu</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Tài khoản: địa chỉ email, họ tên, mật khẩu (chỉ lưu bản băm bcrypt), ngôn ngữ, ngày
              xác minh email
            </td>
            <td>Đăng nhập, liên hệ với bạn</td>
            <td>Tới khi tài khoản bị xóa</td>
          </tr>
          <tr>
            <td>Tổ chức: tên, thành viên và vai trò, địa chỉ email của người được mời</td>
            <td>Làm việc chung trong console</td>
            <td>Khi tổ chức còn tồn tại</td>
          </tr>
          <tr>
            <td>
              Mỗi lượt gọi API: thời điểm, method, đường dẫn không kèm query string, mã trạng thái,
              thời gian xử lý, API key, địa chỉ IP của bên gọi
            </td>
            <td>Trace và log trong console, tìm lỗi và phát hiện lạm dụng</td>
            <td>30 ngày</td>
          </tr>
          <tr>
            <td>Lượt gọi dùng để tính phí: API, thời điểm, mã trạng thái; không có địa chỉ IP</td>
            <td>Tính và chứng minh hóa đơn</td>
            <td>Không tự động xóa</td>
          </tr>
          <tr>
            <td>
              Gói cước, hóa đơn và thanh toán, kèm thông báo của ngân hàng về mỗi khoản chuyển
            </td>
            <td>Tính cước và kế toán</td>
            <td>Không tự động xóa</td>
          </tr>
          <tr>
            <td>
              Nhật ký hoạt động: các lần đăng nhập và thay đổi, kèm thời điểm, địa chỉ email, địa
              chỉ IP và trình duyệt
            </td>
            <td>Bảo mật, cho biết ai đã thay đổi gì</td>
            <td>Không tự động xóa</td>
          </tr>
          <tr>
            <td>Ticket hỗ trợ và bình luận</td>
            <td>Trả lời bạn</td>
            <td>Không tự động xóa</td>
          </tr>
          <tr>
            <td>Thông báo trong console</td>
            <td>Báo tin cho bạn</td>
            <td>90 ngày</td>
          </tr>
          <tr>
            <td>Webhook: các sự kiện đã gửi và phần đầu phản hồi của máy chủ bạn</td>
            <td>Hiển thị lịch sử gửi, gửi lại</td>
            <td>30 ngày</td>
          </tr>
          <tr>
            <td>Bộ đếm số lần đăng nhập sai</td>
            <td>Chặn người dò mật khẩu</td>
            <td>15 phút</td>
          </tr>
          <tr>
            <td>
              Log máy chủ: đường dẫn của những request bị lỗi phía chúng tôi, không kèm query string
            </td>
            <td>Tìm lỗi</td>
            <td>Tới khi bị ghi đè bởi log mới</td>
          </tr>
        </tbody>
      </table>
      <p>
        Chúng tôi không lưu nội dung lượt gọi API và phản hồi, trừ một ngoại lệ: khi tổ chức của bạn
        bật cache cho một API, phản hồi được giữ trong thời gian đã đặt, tối đa 24 giờ. API key chỉ
        được lưu dưới dạng bản băm, secret ký chỉ được lưu ở dạng mã hóa.
      </p>
      <h2>3. Cookie và bộ nhớ trình duyệt</h2>
      <table>
        <thead>
          <tr>
            <th>Tên</th>
            <th>Để làm gì</th>
            <th>Trong bao lâu</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>NEXT_LOCALE</code> (cookie của trang web này)
            </td>
            <td>Ngôn ngữ bạn chọn; chỉ được đặt khi bạn chọn ngôn ngữ</td>
            <td>1 năm</td>
          </tr>
          <tr>
            <td>
              <code>refresh_token</code> (cookie của console)
            </td>
            <td>Giữ trạng thái đăng nhập; mã trên trang không đọc được</td>
            <td>7 ngày</td>
          </tr>
          <tr>
            <td>
              <code>saas_lang</code> (local storage của console)
            </td>
            <td>Ngôn ngữ bạn chọn</td>
            <td>Tới khi bạn xóa</td>
          </tr>
          <tr>
            <td>
              <code>saas_reloaded_at</code> (session storage của console)
            </td>
            <td>Chỉ tải lại một lần khi console có phiên bản mới</td>
            <td>Tới khi bạn đóng tab</td>
          </tr>
        </tbody>
      </table>
      <p>Chúng tôi không dùng cookie để quảng cáo hay phân tích truy cập.</p>
      <h2>4. Ai nhận được dữ liệu</h2>
      <ul>
        <li>
          <strong>Thành viên trong tổ chức của bạn</strong>, trong phạm vi vai trò của họ. Chủ sở
          hữu và quản trị viên còn xem được nhật ký hoạt động của tổ chức.
        </li>
        <li>
          <strong>Quản trị viên nền tảng</strong>, cho các mục đích nêu trong điều khoản sử dụng.
        </li>
        <li>
          <strong>Backend được gọi qua gateway</strong>: nhận lượt gọi và địa chỉ IP của bên gọi,
          nhưng không nhận API key và cookie.
        </li>
        <li>
          <strong>Google (Gmail)</strong> gửi email của chúng tôi, ví dụ email xác minh địa chỉ hoặc
          đặt lại mật khẩu. Google nhận địa chỉ email và nội dung email.
        </li>
        <li>
          <strong>VietQR (img.vietqr.io)</strong>: khi bạn mở mã thanh toán của hóa đơn, trình duyệt
          tải hình từ đó. VietQR thấy địa chỉ IP của bạn, số tiền và số hóa đơn.
        </li>
        <li>
          <strong>Đơn vị cho thuê máy chủ.</strong> Tên và quốc gia sẽ được bổ sung tại đây trước
          khi chính sách có hiệu lực.
        </li>
      </ul>
      <p>Chúng tôi không bán dữ liệu và không dùng dữ liệu để quảng cáo.</p>
      <h2>5. Quyền của bạn</h2>
      <p>
        Bạn đổi được họ tên và mật khẩu trong console. Bạn cũng có thể hỏi chúng tôi đang lưu dữ
        liệu nào về bạn, yêu cầu sửa hoặc xóa dữ liệu đó. Console chưa có nút xóa tài khoản, nên hãy
        liên hệ với chúng tôi. Một số dữ liệu, như hóa đơn, phải được giữ trong thời gian pháp luật
        yêu cầu.
      </p>
      <h2>6. Liên hệ</h2>
      <Contact />
    </>
  );
}

export const vi: LegalBodies = { terms: Terms, privacy: Privacy };
