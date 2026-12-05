using LeadManagement.Core.Entities;

namespace LeadManagement.Tests.Unit;

public sealed class LeadEntityTests
{
    [Fact]
    public void Setting_email_and_phone_keeps_the_normalized_columns_in_sync()
    {
        var lead = new Lead { Email = " LUAN.GASHI@email.com ", Phone = "044-123-456" };

        Assert.Equal("luan.gashi@email.com", lead.NormalizedEmail);
        Assert.Equal("38344123456", lead.NormalizedPhone);

        lead.Email = "new@email.com";
        lead.Phone = "+383 49 222 333";

        Assert.Equal("new@email.com", lead.NormalizedEmail);
        Assert.Equal("38349222333", lead.NormalizedPhone);
    }

    [Fact]
    public void Setting_the_name_keeps_the_search_column_in_sync()
    {
        var lead = new Lead { FullName = "Ëlira Çeku" };
        Assert.Equal("ëlira çeku", lead.NormalizedFullName);

        lead.FullName = "Blerinë Hoxha";
        Assert.Equal("blerinë hoxha", lead.NormalizedFullName);
    }

    [Fact]
    public void A_new_lead_starts_at_version_1()
    {
        Assert.Equal(1, new Lead().Version);
    }
}
